// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package seeders

import (
	"context"

	laravel "go.laravel.com"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/allocations"
	"coldfront.dev/core/audit"
	"coldfront.dev/core/factories"
	"coldfront.dev/core/fields"
	"coldfront.dev/core/models"
	"coldfront.dev/plugins/billing"
	"coldfront.dev/plugins/catalog"
	"coldfront.dev/plugins/slurm"
	"coldfront.dev/plugins/storage"
)

// demo tells the story of a few research groups over the last 200 days. Every account has the password "password".
func demo(ctx context.Context) error {
	for _, name := range []string{"storage", "slurm"} {
		if err := laravel.CallSeeder(ctx, name); err != nil {
			return err
		}
	}
	s := &story{ctx: ctx, began: date.Now(ctx)}

	ada := s.user("Ada Admin", "ada", "admin@example.com", factories.Admin)
	pat := s.user("Pat Investigator", "pat", "pi@example.com")
	sam := s.user("Sam Student", "sam", "student@example.com")
	morgan := s.user("Morgan Glaciologist", "morgan", "climate@example.com")
	dana := s.user("Dana Dean", "dana", "dean@example.com")
	robin := s.user("Robin Outsider", "robin", "outsider@example.com")
	s.user("Lee Alum", "lee", "alum@example.com", func(user *models.User) { user.DeactivatedAt = new(s.past(150)) })
	quinn := s.user("Quinn Engineer", "quinn", "engineer@example.com")

	s.on(200, ada, func(ctx context.Context) error { return model.CreateMany(ctx, customFields) })

	s.on(195, ada, func(ctx context.Context) error {
		return model.CreateMany(ctx, []billing.Rate{
			{ResourceType: "storage.resource", ResourceID: idOf[storage.Resource](s, "Research storage"), PriceCents: 5_00},
			{ResourceType: "storage.resource", ResourceID: idOf[storage.Resource](s, "Scratch"), PriceCents: 2_00},
			{ResourceType: "slurm.cluster", ResourceID: idOf[slurm.Cluster](s, "glacier"), PriceCents: 15_00},
			{ResourceType: "slurm.partition", ResourceID: idOf[slurm.Partition](s, "gpu"), PriceCents: 40_00},
		})
	})

	s.on(194, ada, func(ctx context.Context) error {
		return model.Create(ctx, &billing.Allowance{
			ResourceType: "storage.resource", ResourceID: idOf[storage.Resource](s, "Research storage"), Quantity: 1 << 40,
		})
	})

	seats := []fields.Field{
		{Name: "seats", Label: "Seats", Help: "One for each computer.", Type: fields.Integer, Required: true},
		{Name: "platform", Label: "Platform", Type: fields.Select, Required: true, Options: []fields.Option{
			{Value: "Linux", Label: "Linux"}, {Value: "macOS", Label: "macOS"}, {Value: "Windows", Label: "Windows"},
		}},
	}
	s.on(199, ada, func(ctx context.Context) error {
		return model.CreateMany(ctx, []catalog.Resource{
			{Name: "Statistics license", Description: new("Yearly seats for the statistics package"), Available: true, Fields: db.NewJSON(seats)},
			{Name: "Cryo microscope", Description: new("Sessions with an operator, on weekdays"), Available: true, Fields: db.NewJSON([]fields.Field{
				{Name: "sessions", Label: "Sessions", Help: "Each one lasts four hours.", Type: fields.Integer, Required: true},
				{Name: "first_choice", Label: "Preferred first day", Type: fields.Date},
				{Name: "biohazard", Label: "The samples are hazardous", Type: fields.Boolean},
			})},
		})
	})

	college := s.tenant(199, ada, nil, "Arts and Sciences")
	biology := s.tenant(199, ada, college, "Biology")
	earth := s.tenant(199, ada, college, "Earth Sciences")
	engineering := s.tenant(199, ada, nil, "Engineering")
	s.on(199, ada, func(ctx context.Context) error {
		if err := model.Attach(ctx, college, "managers", dana.ID); err != nil {
			return err
		}

		return audit.Record(ctx, *college, "updated", []model.Change{{Column: "manager", New: dana.Email}})
	})
	s.on(198, ada, func(ctx context.Context) error {
		return model.Create(ctx, &models.ResourceTenant{
			ResourceType: "slurm.cluster", ResourceID: idOf[slurm.Cluster](s, "moraine"), TenantID: earth.ID,
		})
	})

	folding := s.project(190, pat, "Protein folding at scale", "Predicts how proteins fold, with models trained on GPUs.", map[string]any{
		"field_of_science": "Biology", "grant_number": "BIO-0042", "grant_ends": s.day(400).String(), "group_size": 6, "human_subjects": true,
	})
	ice := s.project(180, morgan, "Arctic ice models", "Simulates sea ice through the next century.", map[string]any{
		"field_of_science": "Earth science", "grant_number": "GEO-1234", "grant_ends": s.day(800).String(), "group_size": 14, "human_subjects": false,
	})
	s.assign(179, ada, folding, biology)
	s.assign(179, ada, ice, earth)
	s.on(179, ada, func(ctx context.Context) error {
		return model.Create(ctx, &billing.Discount{Reason: "Startup funds", ProjectID: &folding.ID, Percent: new(int64(25))})
	})
	s.join(178, folding, pat, sam)

	icelab := models.Group{Name: "icelab", Description: new("Shared files of the ice modelers")}
	s.on(177, ada, func(ctx context.Context) error {
		if err := model.Create(ctx, &icelab); err != nil {
			return err
		}
		if err := model.Attach(ctx, &icelab, "users", quinn.ID); err != nil {
			return err
		}

		return model.Update(ctx, ice, db.Values{"group_id": icelab.ID})
	})

	permafrost := s.project(125, morgan, "Permafrost survey", "Maps frozen ground from aerial photos.", map[string]any{"field_of_science": "Earth science", "group_size": 3})
	s.assign(124, ada, permafrost, earth)
	detectors := s.project(75, quinn, "Detector calibration", "Corrects the readings of particle detectors.", map[string]any{"field_of_science": "Physics", "group_size": 8})
	s.assign(74, ada, detectors, engineering)
	catalysts := s.project(35, quinn, "Catalyst screening", "Looks for cheaper catalysts.", map[string]any{"field_of_science": "Chemistry", "group_size": 4})
	s.assign(34, ada, catalysts, engineering)

	structures := s.request(175, pat, folding, space(10), models.Allocation{
		ResourceType: "storage.resource", ResourceID: idOf[storage.Resource](s, "Research storage"),
		Justification: "Predicted structures and training data", CustomFields: costCenter("BIO-7"),
	})
	s.activate(174, ada, structures)

	training := s.request(170, pat, folding, hours(50_000, "high"), models.Allocation{
		ResourceType: "slurm.partition", ResourceID: idOf[slurm.Partition](s, "gpu"), EndsOn: s.day(20),
		Justification: "Training the folding model", CustomFields: costCenter("BIO-7"),
	})
	s.activate(169, ada, training)

	simulations := s.request(160, morgan, ice, hours(200_000, nil), models.Allocation{
		ResourceType: "slurm.cluster", ResourceID: idOf[slurm.Cluster](s, "glacier"), EndsOn: s.day(160),
		Justification: "Century-long ensemble runs", CustomFields: costCenter("GEO-2"),
	})
	s.activate(159, ada, simulations)

	output := s.request(150, morgan, ice, space(60), models.Allocation{
		ResourceType: "storage.resource", ResourceID: idOf[storage.Resource](s, "Research storage"), EndsOn: s.day(500),
		Justification: "Output of the ensemble runs", CustomFields: costCenter("GEO-2"),
	})
	s.activate(149, ada, output)

	s.join(140, folding, pat, robin)
	s.leave(130, folding, pat, robin)

	copies := s.request(120, sam, folding, space(4), models.Allocation{
		ResourceType: "storage.resource", ResourceID: idOf[storage.Resource](s, "Scratch"),
		Justification: "A second copy of the training data", CustomFields: costCenter("BIO-7"),
	})
	s.decide(119, ada, copies, models.Denied)
	s.review(119, ada, copies, models.DeniedAllocation, "Research storage already keeps two copies of everything.")

	temporary := s.request(100, pat, folding, space(2), models.Allocation{
		ResourceType: "storage.resource", ResourceID: idOf[storage.Resource](s, "Scratch"),
		Justification: "Temporary files for training", CustomFields: costCenter("BIO-7"),
	})
	s.activate(99, ada, temporary)

	workshop := s.request(95, morgan, ice, hours(500, "normal"), models.Allocation{
		ResourceType: "slurm.partition", ResourceID: idOf[slurm.Partition](s, "teaching"), EndsOn: s.day(-5),
		Justification: "Workshop on ice models", CustomFields: costCenter("GEO-2"),
	})
	s.activate(94, ada, workshop)
	s.decide(4, nil, workshop, models.Expired)

	more := s.change(90, pat, structures, nil, space(20), "The new model writes twice as much")
	s.on(88, ada, func(ctx context.Context) error { return allocations.DecideChange(ctx, more.ID, models.ChangeApproved) })
	s.on(88, nil, func(ctx context.Context) error {
		approved, err := model.Find[models.ChangeRequest](ctx, more.ID)
		if err != nil {
			return err
		}

		return model.Update(ctx, &approved, db.Values{"status": models.ChangeApplied})
	})

	larger := s.change(60, pat, training, s.day(200), hours(150_000, "high"), "We would like to train two more models")
	s.on(58, ada, func(ctx context.Context) error { return allocations.DecideChange(ctx, larger.ID, models.ChangeDenied) })

	s.decide(40, ada, temporary, models.Revoked)
	s.review(40, ada, temporary, models.RevokedAllocation, "Nobody has opened these files for a month.")

	// No installed plugin provides this type, so its page shows what is left when a plugin is removed.
	tenancy := models.Allocation{
		ProjectID: ice.ID, RequesterID: morgan.ID, ResourceType: "cloud.tenancy", ResourceID: 1, Status: models.Active,
		Justification: "Public data portal", StartsOn: s.day(-30), CustomFields: costCenter("GEO-2"), CreatedAt: s.past(30),
	}
	s.on(30, morgan, func(ctx context.Context) error { return model.Create(ctx, &tenancy) })

	// Its last day was yesterday, so the next run of allocations:end closes it.
	course := s.request(50, sam, folding, hours(400, "normal"), models.Allocation{
		ResourceType: "slurm.partition", ResourceID: idOf[slurm.Partition](s, "teaching"), EndsOn: s.day(-1),
		Justification: "Exercises for the structural biology course", CustomFields: costCenter("BIO-9"),
	})
	s.activate(49, ada, course)

	license := s.request(45, pat, folding, fields.Values{"seats": int64(3), "platform": "Linux"}, models.Allocation{
		ResourceType: "catalog.resource", ResourceID: idOf[catalog.Resource](s, "Statistics license"), EndsOn: s.day(320),
		Justification: "Error bars for the benchmark paper", CustomFields: costCenter("BIO-7"),
	})
	s.activate(44, ada, license)

	s.use(structures, 174, 0, 1)
	s.use(training, 169, 0, 3)
	s.use(simulations, 159, 0, 1)
	s.use(output, 149, 0, 0.5)
	s.use(temporary, 99, 40, 1)
	s.use(workshop, 94, 5, 1)
	s.use(course, 49, 0, 1)
	s.allowed(structures, 88, 10<<40)
	s.invoices(6, ice)

	s.change(3, morgan, simulations, s.day(525), hours(300_000, nil), "Reviewers asked for a second scenario")
	scratch := s.request(2, pat, folding, space(10), models.Allocation{
		ResourceType: "storage.resource", ResourceID: idOf[storage.Resource](s, "Scratch"), EndsOn: s.day(60),
		Justification: "Intermediate results. This is more than Scratch holds, so the storage plugin refuses an approval.", CustomFields: costCenter("BIO-7"),
	})
	s.request(1, sam, folding, hours(5_000, "normal"), models.Allocation{
		ResourceType: "slurm.partition", ResourceID: idOf[slurm.Partition](s, "general"), EndsOn: s.day(180),
		Justification: "Analysis for my thesis", CustomFields: costCenter("BIO-9"),
	})

	s.comment(1, ada, scratch, "Scratch has 5 TB in total. Could the results go to Research storage instead?")
	s.comment(0, pat, scratch, "They are only needed for a few weeks, so we would rather not pay for that space. Would 4 TB work?")
	s.comment(20, morgan, ice, "The next ensemble starts in February, so expect more output from then on.")
	deadline := s.tag(150, ada, "Deadline", "red")
	s.tag(150, ada, "New group", "blue")
	sensitive := s.tag(150, ada, "Sensitive data", "orange")
	label(s, folding, sensitive)
	label(s, training, deadline, sensitive)
	label(s, simulations, deadline)

	s.on(1, pat, func(ctx context.Context) error {
		return model.Create(ctx, &models.ProjectInvitation{
			ProjectID: folding.ID, InviterID: pat.ID, Email: "newcomer@example.com", ExpiresAt: s.past(-13),
		})
	})

	// The years are relative, so the dashboard's charts never go stale.
	year := int64(s.began.Year())
	s.paper(180, pat, folding, year-3, "Demo Journal of Biology", "A benchmark for fold prediction", "Pat Investigator")
	s.paper(180, pat, folding, year-2, "Demo Conference on Learning", "Training fold models on small clusters", "Pat Investigator", "Sam Student")
	s.paper(160, morgan, ice, year-4, "Demo Letters on Climate", "Sea ice drift from satellite images", "Morgan Glaciologist")
	s.paper(160, morgan, ice, year-2, "Demo Letters on Climate", "How thin ice breaks in summer", "Morgan Glaciologist")
	s.paper(120, morgan, ice, year-1, "Demo Journal of Oceans", "Ensembles of century-long ice runs", "Morgan Glaciologist")
	s.paper(110, pat, folding, year-1, "Demo Journal of Biology", "Protein shapes at low temperature", "Sam Student", "Pat Investigator")
	s.paper(100, morgan, ice, year-1, "Demo Letters on Climate", "Melt ponds and the light they take in", "Morgan Glaciologist")
	s.paper(80, morgan, ice, year, "Demo Journal of Oceans", "Fresh water from the Arctic", "Morgan Glaciologist")
	s.paper(70, pat, folding, year, "Demo Journal of Biology", "Folding large complexes with few templates", "Pat Investigator", "Sam Student")

	s.award(185, pat, folding, -1100, 180_000_00, "DEMO-0456", "Example Health Fund", "Shapes of membrane proteins")
	s.award(185, pat, folding, -400, 320_000_00, "DEMO-0789", "Example Science Foundation", "Fold prediction for everyone")
	s.award(170, morgan, ice, -760, 95_000_00, "DEMO-0901", "Example Polar Trust", "Drift buoys in the Beaufort Sea")
	s.award(170, morgan, ice, -200, 450_000_00, "DEMO-1234", "Example Science Foundation", "Sea ice through the next century")

	return s.err
}

var customFields = []models.CustomField{
	{
		Subject: "project", Name: "field_of_science", Label: "Field of science", Type: string(fields.Select), Required: true,
		Options: db.NewJSON([]string{"Biology", "Chemistry", "Earth science", "Physics"}),
	},
	{Subject: "project", Name: "grant_number", Label: "Grant number", Type: string(fields.Text)},
	{Subject: "project", Name: "grant_ends", Label: "Grant ends", Type: string(fields.Date)},
	{Subject: "project", Name: "group_size", Label: "Group size", Type: string(fields.Integer)},
	{Subject: "project", Name: "human_subjects", Label: "Involves human subjects", Type: string(fields.Boolean)},
	{Subject: "allocation", Name: "cost_center", Label: "Cost center", Type: string(fields.Text)},
}

func costCenter(code string) db.JSON[map[string]any] {
	return db.NewJSON(map[string]any{"cost_center": code})
}

func space(terabytes int64) fields.Values {
	return fields.Values{"hard_limit_bytes": terabytes << 40}
}

func hours(amount int64, qos any) fields.Values {
	return fields.Values{"cpu_hours": amount, "qos": qos}
}

func (s *story) user(name, username, email string, states ...func(*models.User)) *models.User {
	if s.err != nil {
		return &models.User{}
	}
	states = append(states, func(user *models.User) { user.Name, user.Username, user.Email = name, username, email })
	user, err := factories.User.Create(s.ctx, states...)
	s.err = err

	return &user
}

func idOf[T any](s *story, name string) int64 {
	if s.err != nil {
		return 0
	}
	record, err := model.Query[T]().WhereEq("name", name).First(s.ctx)
	if err != nil {
		s.err = err

		return 0
	}

	return model.Keys([]T{record})[0].(int64)
}
