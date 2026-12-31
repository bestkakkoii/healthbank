// Copyright (c) 2026 bestkakkoii llc. SPDX-License-Identifier: MIT
// This file lives under testdata and only enters a synthetic Go build overlay.
package nhi

import (
	"archive/zip"
	"encoding/json"
	"fmt"
	"image"
	"image/png"
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync/atomic"
	"time"
)

var fixtureLog = true
var fixtureActive atomic.Int32

func chainFixture(r *http.Request) (*http.Response, error) {
	active := fixtureActive.Add(1)
	defer fixtureActive.Add(-1)
	modeBytes, _ := os.ReadFile(".tools/chain2/mode")
	mode := strings.TrimSpace(string(modeBytes))
	path := r.URL.Path
	if fixtureLog {
		file, err := os.OpenFile(".tools/evidence/logs/a-upstream.txt", os.O_APPEND|os.O_WRONLY|os.O_CREATE, 0600)
		if err != nil {
			return nil, err
		}
		fmt.Fprintf(file, "%s active=%d %s %s\n", time.Now().UTC().Format(time.RFC3339Nano), active, mode, path)
		file.Close()
	}
	w := httptest.NewRecorder()
	w.Header().Set("Content-Type", "application/json")
	emit := func(v any) { _ = json.NewEncoder(w).Encode(v) }
	if mode == "slow" {
		select {
		case <-time.After(3 * time.Second):
		case <-r.Context().Done():
			return nil, r.Context().Err()
		}
	}
	if mode == "down" || (mode == "partial" && strings.Contains(path, "3306")) {
		w.WriteHeader(503)
		return w.Result(), nil
	}
	if mode == "expired" {
		w.WriteHeader(401)
		return w.Result(), nil
	}
	rows := []map[string]any{}
	for i := 1; i <= 8; i++ {
		rows = append(rows, map[string]any{"reaL_INSPECT_DATE": fmt.Sprintf("114/%02d/01", i), "funC_DATE": "114/01/01", "assaY_UPLOAD_DATE": "114/09/01", "ordeR_CODE": "09004C", "ordeR_NAME": "Synthetic", "assaY_ITEM_NAME": "Triglyceride", "assaY_VALUE": fmt.Sprint(90 + i), "uniT_DATA": "mg/dL", "consulT_VALUE": "[0][150]", "hosP_ABBR": "合成示範機構", "orI_TYPE": "A", "assaY_MARK": 0})
	}
	for _, spec := range officialExportSpecs {
		if path == spec.path+"/page_load" {
			emit(map[string]any{spec.root: []any{}})
			return w.Result(), nil
		}
	}
	switch path {
	case "/api/ihke3000/ihke3205s02/page_load":
		emit(map[string]any{"sP_IHKE3205S04": []any{}, "sP_IHKE3205S03": []any{}, "devicelist": []any{}, "act_os": "SOURCE_UNKNOWN", "act_os1": false, "act_os2": "0", "act_os3": nil})
	case "/api/ihke3000/ihke3205s02/SP_IHKE3205S08":
		emit(map[string]any{"sP_IHKE3205S09": []any{}})
	case "/api/ihke3000/ihke3208s01/SP_IHKE3208S01":
		emit(map[string]any{"sP_IHKE3208S01": []any{}})
	case "/api/ihke3000/IHKE3799S01/page_load":
		emit(map[string]any{"c_WAISTLINE": "82", "c_WAISTLINE_D": "110/01/01"})
	case "/api/ihke3000/ihke3206s01/SP_IHKE3206S06", "/api/ihke3000/ihke3207s02/SP_IHKE3207S07":
		emit(map[string]any{"ResultStatus": true, "DateList": []any{}, "CalList": []any{}})
	case "/api/ihke3000/ihke3720s01/SP_IHKE3720S01":
		emit(map[string]any{"sP_IHKE3720S01": map[string]string{"status": "N"}, "sP_IHKE3720S02": map[string]any{}})
	case "/api/ihke3000/IHKE3709S01/page_load":
		emit(map[string]any{"isshowDR": false, "showmain": true, "showcontent": false})
	case "/api/ihke3000/ihke3726s01/SP_IHKE3726S01":
		emit(map[string]any{"hasillCategory": false, "bp_IHKE3726S02": nil, "sP_IHKE3726S02": []any{}})
	case "/api/ihke3000/ihke3406s02/SP_IHKE3406S02":
		emit(map[string]any{"sP_IHKE3406S02_Data": []any{}})
	case "/api/ihke3000/ihke3714s06/pageload":
		emit(map[string]any{"agreePoint": false})
	case "/api/ihke3000/IHKE3712S01/page_load", "/api/ihke3000/ihke3518s01/page_load":
		emit(map[string]any{"hasData": false})
	case "/api/ihke3000/IHKE3713S01/SP_IHKE3713S01":
		emit(map[string]any{"codE_CNAME": "Synthetic"})
	case "/api/ihke3000/IHKE3713S01/SP_IHKE3713S08":
		emit(map[string]any{"field_type": []any{}})
	case "/api/ihke3000/IHKE3713S01/SP_IHKE3713S07_V02":
		emit("NoData")
	case "/api/ihke3000/ihke3204s01/pageload":
		emit(map[string]any{"status": "N"})
	case "/api/ihke3000/ihke3502s01/IHKE3502S01":
		emit(map[string]any{"NoData": true, "SGPTALTDetail": nil, "HBeAgDetail": nil})

	case "/api/ihke3000/ihke3101s01/page_load":
		emit(map[string]string{"push_msg": ""})
	case loginPage:
		w.Header().Set("Content-Type", "text/html")
		fmt.Fprint(w, "<!doctype html><html><head><title>Synthetic login</title></head><body>Fixture</body></html>")
	case captchaPath:
		w.Header().Set("Content-Type", "image/png")
		_ = png.Encode(w, image.NewRGBA(image.Rect(0, 0, 40, 20)))
	case loginPath:
		var input map[string]string
		if json.NewDecoder(r.Body).Decode(&input) != nil || input["c_ValidCode"] != "TEST" || input["c_id"] != "A000000000" {
			emit(map[string]string{"error_code": "INVALID"})
			break
		}
		emit(map[string]string{"error_code": "Z003A", "jwt_token": "synthetic.only.fixture"})
	case refreshPath, logoutPath:
		emit(map[string]string{"error_code": "0000", "jwt_token": "synthetic.only.fixture"})
	case pageLoadPath:
		emit(map[string]any{"sdate": "2025-01-01", "edate": "2025-12-31", "counts": "8", "sP_IHKE3409S02_Data": rows})
	case "/api/ihke3000/ihke3801s01/page_load":
		emit(map[string]any{"sp_IHKE3801S01_data": []any{map[string]any{"seq_NO": "SYNTHETIC", "title": "JSON", "txt_DATE": "115/10/27", "file_txt_DATE": "115/10/28", "status": "合成示範", "flag": "4"}}})
	case "/api/ihke3000/ihke3801s02/page_load":
		emit(map[string]string{"status": "1"})
	case "/api/ihke3000/ihke3801s01/download", "/api/ihke3000/ihke3801s02/download":
		w.Header().Set("Content-Type", "application/octet-stream")
		z := zip.NewWriter(w)
		f, _ := z.Create("synthetic.json")
		_, _ = fmt.Fprint(f, `{"synthetic":true}`)
		_ = z.Close()
	case searchPath:
		emit(rows)
	default:
		obj := map[string]any{}
		array := strings.HasSuffix(path, "/search")
		for _, s := range medicalSpecs {
			if s.listPath == path {
				obj[s.listRoot] = []any{}
			}
		}
		for _, s := range supplements {
			if strings.Contains(path, s.module) {
				obj[s.root] = []any{}
			}
		}
		for _, s := range providerSpecs {
			for _, q := range s.requests {
				if q.path != path {
					continue
				}
				array = q.responseArray
				for _, section := range q.sections {
					if section.root != "" {
						if section.object || section.keyed {
							obj[section.root] = map[string]any{}
						} else {
							obj[section.root] = []any{}
						}
					}
				}
			}
		}
		if strings.Contains(path, "3408s01/page_load") {
			obj["sp_IHKE3408S01_data"] = []any{}
		}
		if strings.Contains(path, "3402s01/SP") {
			obj["sP_IHKE3402S01_Data"] = []any{}
		}
		if strings.Contains(path, "3403s01/IHKE") {
			array = true
		}
		if array {
			emit([]any{})
		} else {
			emit(obj)
		}
	}
	return w.Result(), nil
}
