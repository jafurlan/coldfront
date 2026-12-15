// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package research

import (
	"context"
	"errors"
	"html"
	"net/http"
	"net/url"
	"regexp"
	"strconv"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/httpclient"
)

// Source is a public catalog that users search, such as Crossref.
type Source[T any] interface {
	Name() string
	Search(ctx context.Context, terms string) ([]T, error)
	// Find returns ErrNotFound when the source has no record with that key.
	Find(ctx context.Context, key string) (T, error)
}

var ErrNotFound = errors.New("research: not found")

const results = "10"

func client() *httpclient.Client {
	return httpclient.Timeout(8 * time.Second).AcceptJSON().EnsureSuccessful()
}

// Crossref finds publications through api.crossref.org, which needs no key.
type Crossref struct{}

func (Crossref) Name() string { return "Crossref" }

type crossrefWork struct {
	DOI    string   `json:"DOI"`
	Title  []string `json:"title"`
	Author []struct {
		Given  string `json:"given"`
		Family string `json:"family"`
		// Name is set for groups instead of Given and Family.
		Name string `json:"name"`
	} `json:"author"`
	Journal []string `json:"container-title"`
	Issued  struct {
		Parts [][]*int64 `json:"date-parts"`
	} `json:"issued"`
}

func (c Crossref) Search(ctx context.Context, terms string) ([]Publication, error) {
	if key := normalizeDOI(terms); key != "" {
		work, err := c.Find(ctx, key)
		if errors.Is(err, ErrNotFound) {
			return nil, nil
		}

		return []Publication{work}, err
	}
	answer, err := client().Query(url.Values{
		"query.bibliographic": {terms}, "rows": {results}, "select": {"DOI,title,author,container-title,issued"},
	}).GetJSON[struct {
		Message struct {
			Items []crossrefWork `json:"items"`
		} `json:"message"`
	}](ctx, "https://api.crossref.org/works")
	if err != nil {
		return nil, err
	}
	works := make([]Publication, len(answer.Message.Items))
	for i, item := range answer.Message.Items {
		works[i] = item.publication()
	}

	return works, nil
}

func (Crossref) Find(ctx context.Context, key string) (Publication, error) {
	key = normalizeDOI(key)
	if key == "" {
		return Publication{}, ErrNotFound
	}
	answer, err := client().URLParameters("doi", key).GetJSON[struct {
		Message crossrefWork `json:"message"`
	}](ctx, "https://api.crossref.org/works/{doi}")
	if status, ok := errors.AsType[*httpclient.StatusError](err); ok && status.Response.Status == http.StatusNotFound {
		return Publication{}, ErrNotFound
	}

	return answer.Message.publication(), err
}

// Crossref's titles can hold markup, such as <i>E. coli</i>.
var markup = regexp.MustCompile(`</?[a-zA-Z][^>]*>`)

func plain(text string) string {
	return strings.Join(strings.Fields(html.UnescapeString(markup.ReplaceAllString(text, ""))), " ")
}

func (w crossrefWork) publication() Publication {
	record := Publication{DOI: new(strings.ToLower(w.DOI)), Title: "Untitled", Authors: db.NewJSON([]string{})}
	if len(w.Title) > 0 && plain(w.Title[0]) != "" {
		record.Title = plain(w.Title[0])
	}
	for _, author := range w.Author {
		record.Authors.V = append(record.Authors.V, strings.TrimSpace(author.Given+" "+author.Family+author.Name))
	}
	if len(w.Journal) > 0 {
		record.Journal = new(plain(w.Journal[0]))
	}
	if len(w.Issued.Parts) > 0 && len(w.Issued.Parts[0]) > 0 {
		record.Year = w.Issued.Parts[0][0]
	}

	return record
}

// NSF finds awards of the US National Science Foundation, whose service needs no key.
type NSF struct{}

func (NSF) Name() string { return "NSF" }

var awardNumber = regexp.MustCompile(`^[0-9]{7}$`)

type nsfAward struct {
	ID     string `json:"id"`
	Agency string `json:"agency"`
	Title  string `json:"title"`
	Amount string `json:"estimatedTotalAmt"`
	Start  string `json:"startDate"`
	End    string `json:"expDate"`
}

func (n NSF) Search(ctx context.Context, terms string) ([]Award, error) {
	if awardNumber.MatchString(terms) {
		return n.get(ctx, url.Values{"id": {terms}})
	}

	return n.get(ctx, url.Values{"keyword": {terms}, "rpp": {results}})
}

func (n NSF) Find(ctx context.Context, key string) (Award, error) {
	if !awardNumber.MatchString(key) {
		return Award{}, ErrNotFound
	}
	awards, err := n.get(ctx, url.Values{"id": {key}})
	if err != nil {
		return Award{}, err
	}
	if len(awards) == 0 {
		return Award{}, ErrNotFound
	}

	return awards[0], nil
}

func (n NSF) get(ctx context.Context, query url.Values) ([]Award, error) {
	query.Set("printFields", "id,agency,title,estimatedTotalAmt,startDate,expDate")
	answer, err := client().Query(query).GetJSON[struct {
		Response struct {
			Awards []nsfAward `json:"award"`
		} `json:"response"`
	}](ctx, "https://api.nsf.gov/services/v1/awards.json")
	if err != nil {
		return nil, err
	}
	awards := make([]Award, len(answer.Response.Awards))
	for i, found := range answer.Response.Awards {
		awards[i] = Award{Number: found.ID, Agency: found.Agency, Title: plain(found.Title), Source: n.Name(), StartsOn: american(found.Start), EndsOn: american(found.End)}
		if dollars, err := strconv.ParseFloat(found.Amount, 64); err == nil {
			awards[i].AmountCents = new(int64(dollars * 100))
		}
	}

	return awards, nil
}

func american(text string) *date.Date {
	if parsed, err := time.Parse("01/02/2006", text); err == nil {
		return new(date.Of(parsed))
	}

	return nil
}
