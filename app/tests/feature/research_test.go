// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/httpclienttest"

	"coldfront.dev/core/factories"
	"coldfront.dev/core/models"

	"app/tests"
)

func TestPublicationsComeFromCrossrefAndAreShared(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	other := client.Create(factories.Project(&s.outsider))
	work := map[string]any{
		"DOI": "10.1000/ABC", "title": []string{"Growth of <i>E. coli</i> &amp; friends"}, "container-title": []string{"Cells"},
		"author": []map[string]string{{"given": "Ana", "family": "Diaz"}}, "issued": map[string]any{"date-parts": [][]int{{2024, 3}}},
	}
	httpclienttest.New(client).
		Respond("api.crossref.org/works/*", httpclienttest.JSON(map[string]any{"message": work})).
		Respond("api.crossref.org/works?*", httpclienttest.JSON(map[string]any{"message": map[string]any{"items": []any{work}}}))
	path := func(project models.Project) string {
		return fmt.Sprintf("/research/projects/%d/publications", project.ID)
	}

	client.ActingAs(&s.outsider).Get(path(s.project) + "/create?q=coli").AssertNotFound()
	client.ActingAs(&s.owner).Get(path(s.project)+"/create?q=coli").
		AssertProp("results.0.title", "Growth of E. coli & friends").
		AssertProp("results.0.details", "Ana Diaz, Cells, 2024").
		AssertProp("results.0.added", false)
	imported := map[string]string{"key": "10.1000/abc"}
	client.ActingAs(&s.owner).PostJSON(path(s.project)+"/import", imported).AssertValid()
	client.ActingAs(&s.owner).PostJSON(path(s.project)+"/import", imported).AssertValid()
	client.ActingAs(&s.owner).Get(path(s.project)+"/create?q=coli").AssertProp("results.0.added", true)

	byHand := map[string]any{"values": map[string]any{"title": "Another title", "authors": "Ana Diaz", "doi": "https://doi.org/10.1000/ABC"}}
	client.ActingAs(&s.outsider).PostJSON(path(other), byHand).AssertValid()
	client.AssertDatabaseCount("research_publications", 1).AssertDatabaseCount("research_project_publications", 2)
	client.AssertDatabaseHas("research_publications", db.Values{"doi": "10.1000/abc", "title": "Growth of E. coli & friends"})
	client.ActingAs(&s.owner).Get("/research/publications").
		AssertProp("works.data.0.projects.0.name", s.project.Name).
		AssertPropMissing("works.data.0.projects.1")
}

func TestFundingComesFromNSFOrByHand(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	httpclienttest.New(client).Respond("api.nsf.gov/*", httpclienttest.NewSequence(
		httpclienttest.JSON(map[string]any{"response": map[string]any{"award": []any{map[string]string{
			"id": "2608033", "agency": "NSF", "title": "Beyond quartz", "estimatedTotalAmt": "294737", "startDate": "06/01/2027", "expDate": "05/31/2029",
		}}}}),
		httpclienttest.FailedConnection(),
		httpclienttest.FailedConnection(),
	))
	path := fmt.Sprintf("/research/projects/%d/awards", s.project.ID)

	client.ActingAs(&s.owner).PostJSON(path+"/import", map[string]string{"key": "2608033"}).AssertValid()
	client.AssertDatabaseHas("research_awards", db.Values{
		"number": "2608033", "agency": "NSF", "amount_cents": 294_737_00, "starts_on": "2027-06-01", "ends_on": "2029-05-31",
	})
	client.ActingAs(&s.owner).PostJSON(path+"/import", map[string]string{"key": "1234567"}).AssertInvalid("rejection")
	client.ActingAs(&s.owner).Get(path+"/create?q=ice").AssertOK().AssertProp("failed", true)

	award := map[string]any{"title": "Pilot", "agency": "Example Fund", "number": "7", "amount": "1500", "starts_on": "2026-02-01", "ends_on": "2026-01-01"}
	client.ActingAs(&s.owner).PostJSON(path, map[string]any{"values": award}).AssertInvalid("values.ends_on")
	award["ends_on"] = "2026-03-01"
	client.ActingAs(&s.owner).PostJSON(path, map[string]any{"values": award}).AssertValid()
	client.AssertDatabaseHas("research_awards", db.Values{"number": "7", "source": "manual", "amount_cents": 1500_00})
	client.AssertDatabaseCount("research_project_awards", 2)
}
