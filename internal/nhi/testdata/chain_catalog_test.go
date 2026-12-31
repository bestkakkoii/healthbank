// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
package nhi

import (
	"context"
	"net/http"
	"testing"
	"time"
)

func TestSyntheticCatalog(t *testing.T) {
	fixtureLog = false
	defer func() { fixtureLog = true }()
	ids := []string{"medicine", "chronic", "western", "chinese", "dental", "procedure", "hospital", "adult", "self_paid", "imaging", "recent_medicine", "recent_chronic", "recent_procedure", "recent_hospital", "official_files", "official_export_html", "official_export_xml", "official_export_json", "official_export_pdf"}
	for _, info := range ProviderCategories() {
		ids = append(ids, info.ID)
	}
	details := 0
	seen := map[string]bool{}
	for _, id := range ids {
		t.Run(id, func(t *testing.T) {
			var paths []string
			s, err := New()
			if err != nil {
				t.Fatal(err)
			}
			defer s.Close()
			s.client.Transport = errorTransport(func(r *http.Request) (*http.Response, error) {
				paths = append(paths, r.URL.Path)
				return chainFixture(r)
			})
			s.token = "synthetic.only.fixture"
			s.tokenObtainedAt = time.Now()
			ctx := context.Background()
			var result SupplementReport
			if MedicalCategory(id) {
				result, err = s.FetchMedical(ctx, id, Query{})
			} else if ProviderCategory(id) {
				result, err = s.FetchProvider(ctx, id, Query{})
			} else if id == "official_files" {
				result, err = s.FetchOfficialFiles(ctx)
			} else if f, ok := OfficialExportCategory(id); ok {
				result, err = s.FetchOfficialExportOptions(ctx, f)
			} else {
				result, err = s.FetchSupplement(ctx, id, Query{})
			}
			if err != nil {
				t.Errorf("%s %v %v", id, paths, err)
			}
			for _, entry := range result.Entries {
				if entry.DetailID == "" {
					continue
				}
				if id == "official_files" {
					_, err = s.FetchOfficialFileDetail(ctx, entry.DetailID)
				} else if ProviderCategory(id) {
					_, err = s.FetchProviderDetail(ctx, id, entry.DetailID)
				} else {
					t.Fatalf("unexpected detail source %s", id)
				}
				if err != nil {
					t.Fatalf("detail %s: %v", id, err)
				}
				seen[id] = true
				details++
			}
			for _, diagnostic := range result.Diagnostics {
				if diagnostic.Severity == "warning" {
					t.Logf("review %s %s %s %s", id, diagnostic.Section, diagnostic.Code, diagnostic.Message)
				}
			}
			if len(result.Entries) > 100 {
				t.Logf("large %s %v %d", id, paths, len(result.Entries))
			}
		})
	}
	for _, id := range []string{"menstrual", "physiology", "official_files"} {
		if !seen[id] {
			t.Errorf("missing synthetic detail selector for %s", id)
		}
	}
	t.Logf("resolved details: %d", details)
}
