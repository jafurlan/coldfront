// SPDX-FileCopyrightText: (C) University at Buffalo
//
// SPDX-License-Identifier: Apache-2.0

package feature_test

import (
	"fmt"
	"testing"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"coldfront.dev/core/models"
	"coldfront.dev/plugins/catalog"
	"coldfront.dev/plugins/slurm"

	"app/tests"
)

func TestAdministratorsManageStorageSystems(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	form := map[string]string{"name": "Scratch", "root_path": "/scratch/", "capacity": "5 TB"}

	client.ActingAs(&s.owner).PostJSON("/storage-systems", form).AssertForbidden()
	client.ActingAs(&s.admin).PostJSON("/storage-systems", map[string]string{"name": s.resource.Name, "root_path": "scratch", "capacity": "lots"}).
		AssertInvalid("name", "root_path", "capacity")
	client.ActingAs(&s.admin).PostJSON("/storage-systems", form).AssertValid()
	client.AssertDatabaseHas("storage_resources", db.Values{"name": "Scratch", "root_path": "/scratch", "capacity_bytes": 5 * terabyte})
	client.AssertDatabaseHas("audit_entries", db.Values{"subject_type": "storage.resource", "user_id": s.admin.ID})

	s.activate(t, client, "10 TB")
	path := fmt.Sprintf("/storage-systems/%d", s.resource.ID)
	client.ActingAs(&s.admin).PutJSON(path, map[string]string{"name": "Research", "root_path": "/projects", "capacity": "9 TB"}).AssertInvalidMessage("rejection", "10 TB")
	client.ActingAs(&s.admin).PutJSON(path, map[string]string{"name": "Research", "root_path": "/moved", "capacity": "10 TB"}).AssertInvalidMessage("rejection", "/projects")
	client.ActingAs(&s.admin).PutJSON(path, map[string]string{"name": "Research", "root_path": "/projects", "capacity": "10 TB"}).AssertValid()
	client.ActingAs(&s.admin).DeleteJSON(path).AssertInvalid("rejection")
	client.AssertDatabaseHas("storage_resources", db.Values{"id": s.resource.ID, "name": "Research"})

	client.ActingAs(&s.owner).Get("/storage-systems").AssertProp("canManage", false).AssertProp("systems.0.exact_capacity", "10 TB")
}

func TestDeletingAResourceEndsItsReservation(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	tenant := models.Tenant{Name: "Biology"}
	save(t, client, &tenant)
	client.ActingAs(&s.owner).Get("/allocations/create").AssertProp("resources.0.offers.0.projects", nil)
	client.ActingAs(&s.admin).PutJSON(fmt.Sprintf("/resources/storage.resource/%d/tenant", s.resource.ID), map[string]any{"tenant_id": tenant.ID}).AssertValid()
	client.ActingAs(&s.owner).Get("/allocations/create").AssertProp("resources.0.offers.0.projects", []int64{})

	client.ActingAs(&s.admin).DeleteJSON(fmt.Sprintf("/storage-systems/%d", s.resource.ID))
	client.AssertDatabaseEmpty("storage_resources").AssertDatabaseEmpty("resource_tenants")
}

func TestAdministratorsManageSlurm(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	client.ActingAs(&s.owner).PostJSON("/slurm/clusters", map[string]string{"name": "glacier"}).AssertForbidden()
	client.ActingAs(&s.admin).PostJSON("/slurm/clusters", map[string]string{"name": "gla cier"}).AssertInvalid("name")
	client.ActingAs(&s.admin).PostJSON("/slurm/clusters", map[string]string{"name": "glacier"}).AssertValid()
	cluster, err := model.Query[slurm.Cluster]().First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	clusterPath := fmt.Sprintf("/slurm/clusters/%d", cluster.ID)
	client.ActingAs(&s.admin).PostJSON(clusterPath+"/partitions", map[string]any{"name": "gpu", "nodes": 0, "max_hours": 48}).AssertInvalid("nodes")
	gpu := map[string]any{"name": "gpu", "nodes": 4, "max_hours": 48, "up": true}
	client.ActingAs(&s.admin).PostJSON(clusterPath+"/partitions", gpu).AssertValid()
	client.ActingAs(&s.admin).PostJSON(clusterPath+"/partitions", gpu).AssertInvalid("name")
	client.ActingAs(&s.admin).PostJSON("/slurm/qos", map[string]string{"name": "high", "description": "High"}).AssertValid()
	partition, err := model.Query[slurm.Partition]().First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	qos, err := model.Query[slurm.QOS]().First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	partitionPath, qosPath := fmt.Sprintf("/slurm/partitions/%d", partition.ID), fmt.Sprintf("/slurm/qos/%d", qos.ID)

	request := s.request("")
	request["resource_type"], request["resource_id"] = "slurm.partition", partition.ID
	request["extension"] = map[string]any{"cpu_hours": "100", "qos": "high"}
	s.submit(t, client, request)

	gpu["name"] = "a100"
	client.ActingAs(&s.admin).PutJSON(partitionPath, gpu).AssertInvalid("rejection")
	client.ActingAs(&s.admin).PutJSON(clusterPath, map[string]string{"name": "floe"}).AssertInvalid("rejection")
	client.ActingAs(&s.admin).PutJSON(qosPath, map[string]string{"name": "urgent", "description": "High"}).AssertInvalid("rejection")
	client.ActingAs(&s.admin).PutJSON(qosPath, map[string]string{"name": "high", "description": "For deadlines"}).AssertValid()
	for _, path := range []string{qosPath, partitionPath, clusterPath} {
		client.ActingAs(&s.admin).DeleteJSON(path).AssertInvalid("rejection")
	}

	gpu["name"], gpu["nodes"], gpu["up"] = "gpu", 8, false
	client.ActingAs(&s.admin).PutJSON(partitionPath, gpu).AssertValid()
	client.AssertDatabaseHas("slurm_partitions", db.Values{"id": partition.ID, "nodes": 8, "up": false})
}

func TestEachCatalogResourceAsksItsOwnQuestions(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	client.ActingAs(&s.owner).Get("/catalog").AssertForbidden()
	client.ActingAs(&s.admin).PostJSON("/catalog", map[string]string{"name": "Statistics license"}).AssertValid()
	license, err := model.Query[catalog.Resource]().First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	path := fmt.Sprintf("/catalog/%d", license.ID)
	seats := map[string]any{"name": "seats", "label": "Seats", "type": "integer", "required": true, "help": "One for each computer"}
	client.ActingAs(&s.admin).PostJSON(path+"/fields", seats).AssertValid()
	client.ActingAs(&s.admin).PostJSON(path+"/fields", seats).AssertInvalid("name")
	client.ActingAs(&s.admin).PostJSON(path+"/fields", map[string]any{"name": "offline", "label": "Offline", "type": "boolean"}).AssertValid()

	request := s.request("")
	request["resource_type"], request["resource_id"], request["extension"] = "catalog.resource", license.ID, map[string]any{"seats": "3"}
	client.ActingAs(&s.owner).PostJSON("/allocations", request).AssertInvalid("resource_id")
	client.ActingAs(&s.admin).PutJSON(path, map[string]any{"name": license.Name, "available": true}).AssertValid()
	client.ActingAs(&s.owner).Get("/allocations/create").
		AssertProp("resources.0.offers.0.fields.0.name", "hard_limit_bytes").
		AssertProp("resources.3.offers.0.fields.0.name", "seats").
		AssertProp("resources.3.offers.0.fields.0.help", "One for each computer")

	request["extension"] = map[string]any{}
	client.ActingAs(&s.owner).PostJSON("/allocations", request).AssertInvalid("extension.seats")
	request["extension"] = map[string]any{"seats": "3"}
	id := s.submit(t, client, request)
	client.ActingAs(&s.admin).PutJSON(statusPath(id), map[string]string{"status": "approved"}).AssertValid()
	client.ActingAs(&s.owner).Get(allocationPath(id)).
		AssertProp("allocation.status", "active").
		AssertProp("details.0", map[string]string{"label": "Seats", "value": "3"})

	same := map[string]any{"reason": "None", "ends_on": nil, "extension": map[string]any{"seats": "3"}}
	client.ActingAs(&s.owner).PostJSON(allocationPath(id)+"/change-requests", same).AssertInvalid("rejection")
	same["extension"] = map[string]any{"seats": "5"}
	status := s.askForChange(t, client, id, same)
	client.ActingAs(&s.admin).PutJSON(status, map[string]string{"status": "approved"}).AssertValid()
	client.ActingAs(&s.owner).Get(allocationPath(id)).AssertProp("details.0.value", "5")

	client.ActingAs(&s.admin).DeleteJSON(path).AssertInvalid("rejection")
	client.ActingAs(&s.admin).DeleteJSON(path + "/fields/seats")
	client.ActingAs(&s.owner).Get(allocationPath(id)).AssertOK().AssertProp("details.0.label", "Offline")

	offline := map[string]any{"reason": "Field work", "ends_on": nil, "extension": map[string]any{"offline": true}}
	status = s.askForChange(t, client, id, offline)
	client.ActingAs(&s.admin).PutJSON(status, map[string]string{"status": "approved"}).AssertValid()
	answers, err := model.Query[catalog.Request]().WhereEq("allocation_id", id).First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	if answers.Answers.V["seats"] != 5.0 || answers.Answers.V["offline"] != true {
		t.Fatalf("answers after a change without the deleted field: %v", answers.Answers.V)
	}
}

func TestOnlyAdministratorsChangeTheCatalog(t *testing.T) {
	client := tests.New(t)
	s := populate(t, client)
	client.ActingAs(&s.admin).PostJSON("/catalog", map[string]string{"name": "Microscope"}).AssertValid()
	resource, err := model.Query[catalog.Resource]().First(client.Context())
	if err != nil {
		t.Fatal(err)
	}
	path := fmt.Sprintf("/catalog/%d", resource.ID)

	client.ActingAs(&s.owner).Get(path + "/edit").AssertForbidden()
	client.ActingAs(&s.owner).PutJSON(path, map[string]any{"name": "Mine"}).AssertForbidden()
	client.ActingAs(&s.owner).PostJSON(path+"/fields", map[string]any{"name": "a", "label": "A", "type": "text"}).AssertForbidden()
	client.ActingAs(&s.owner).DeleteJSON(path).AssertForbidden()
	client.ActingAs(&s.admin).DeleteJSON(path)
	client.AssertDatabaseEmpty("catalog_resources")
}
