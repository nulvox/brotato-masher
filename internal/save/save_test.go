package save

import (
	"encoding/json"
	"testing"
)

const fixture = `{"version":3,"characters_unlocked":[1,2],"consumables_unlocked":[3],"items_unlocked":[],"upgrades_unlocked":[],"weapons_unlocked":[],"zones_unlocked":[0],"challenges_completed":[10],"data":{"enemies_killed":4,"run_won":0,"chal_hourglass_quit_wave":false,"dig_sites_dug_up":74,"whip_jungle_kills":0,"trophy_hunter_species":[]},"deactivated_update_data":[],"difficulties_unlocked":[{"character_id":"character_test","zones_difficulty_info":[{"difficulty_selected_value":0,"max_selectable_difficulty":6,"zone_id":0,"max_difficulty_beaten":{"difficulty_value":-1,"enemy_damage":1,"enemy_health":1,"enemy_speed":1,"is_coop":false,"nightmare_proj":1,"retries":0,"used_ban_count":0,"wave_number":-1},"max_endless_wave_beaten":{"difficulty_value":-1,"enemy_damage":1,"enemy_health":1,"enemy_speed":1,"is_coop":false,"nightmare_proj":1,"retries":0,"used_ban_count":0,"wave_number":-1}}]}],"inactive_mods":[],"items_bought":{"1":2},"killed_by_enemies":{"2":1},"killed_enemies":{"2":4},"read_announcements":[],"unknown":{"keep":true}}`

func TestSummary(t *testing.T) {
	got, err := Summary([]byte(fixture))
	if err != nil {
		t.Fatal(err)
	}
	if got["version"] != 3 {
		t.Fatalf("version = %#v", got["version"])
	}
	statsMap, ok := got["stats"].(map[string]any)
	if !ok {
		t.Fatal("expected stats map in summary")
	}
	if len(statsMap) != 14 {
		t.Fatalf("expected 14 stats in summary, got %d", len(statsMap))
	}
	if statsMap["dig_sites_dug_up"] != float64(74) {
		t.Fatalf("dig_sites_dug_up = %#v", statsMap["dig_sites_dug_up"])
	}
	knownCounts, ok := got["known_counts"].(map[string]any)
	if !ok {
		t.Fatal("expected known_counts in summary")
	}
	expectedKnown := map[string]int{
		"characters_unlocked":  74,
		"consumables_unlocked": 3,
		"items_unlocked":       294,
		"upgrades_unlocked":    16,
		"weapons_unlocked":     95,
		"zones_unlocked":       3,
		"challenges_completed": 154,
	}
	for k, want := range expectedKnown {
		if knownCounts[k] != want {
			t.Fatalf("known_counts[%s] = %#v, want %d", k, knownCounts[k], want)
		}
	}
}

func TestCatalogCompletenessAndIsolation(t *testing.T) {
	cat := Catalog()
	chars := cat["difficulty_characters"].([]any)
	if len(chars) != 74 {
		t.Fatalf("expected 74 difficulty characters, got %d", len(chars))
	}
	zones := cat["difficulty_zones"].([]any)
	if len(zones) != 3 {
		t.Fatalf("expected 3 difficulty zones, got %d", len(zones))
	}
	weaponTiers := cat["weapon_tiers"].(map[string]any)
	if len(weaponTiers) != 95 {
		t.Fatalf("expected 95 weapon_tiers entries, got %d", len(weaponTiers))
	}
	counters := cat["counter_ids"].(map[string]any)
	if len(counters["items_bought"].([]any)) != 689 {
		t.Fatalf("expected 689 known items_bought IDs, got %d", len(counters["items_bought"].([]any)))
	}
	if len(counters["killed_enemies"].([]any)) != 137 {
		t.Fatalf("expected 137 known killed_enemies IDs, got %d", len(counters["killed_enemies"].([]any)))
	}
	if len(counters["killed_by_enemies"].([]any)) != 137 {
		t.Fatalf("expected 137 known killed_by_enemies IDs, got %d", len(counters["killed_by_enemies"].([]any)))
	}
	names := cat["names"].(map[string]any)
	if names["2999934837"] != "Well-Rounded" {
		t.Fatalf("expected 2999934837 -> Well-Rounded, got %#v", names["2999934837"])
	}
	if names["620340100"] != "Nightmare" {
		t.Fatalf("expected 620340100 -> Nightmare, got %#v", names["620340100"])
	}
	if names["719690340"] != "Acid" {
		t.Fatalf("expected 719690340 -> Acid, got %#v", names["719690340"])
	}
	zoneNames := cat["zone_names"].(map[string]any)
	if zoneNames["0"] != "Crash Zone" || zoneNames["1"] != "The Abyss" || zoneNames["2"] != "The Jungle" {
		t.Fatalf("unexpected zone_names: %#v", zoneNames)
	}
	langs := cat["languages"].([]any)
	if len(langs) != 13 {
		t.Fatalf("expected 13 supported languages, got %d", len(langs))
	}
	localizations := cat["localizations"].(map[string]any)
	if len(localizations) != 13 {
		t.Fatalf("expected 13 localizations, got %d", len(localizations))
	}
	for _, code := range []string{"en", "fr", "de", "es", "it", "pt", "pl", "ru", "tr", "ja", "ko", "zh", "zh_TW"} {
		loc, ok := localizations[code].(map[string]any)
		if !ok {
			t.Fatalf("missing localization for %s", code)
		}
		locNames := loc["names"].(map[string]any)
		if len(locNames) != 1330 {
			t.Fatalf("expected 1330 localized names for %s, got %d", code, len(locNames))
		}
		locZones := loc["zone_names"].(map[string]any)
		if len(locZones) != 3 {
			t.Fatalf("expected 3 localized zone names for %s, got %d", code, len(locZones))
		}
		locChars := loc["character_display_names"].(map[string]any)
		if len(locChars) != 74 {
			t.Fatalf("expected 74 localized character display names for %s, got %d", code, len(locChars))
		}
	}
	if localizations["de"].(map[string]any)["names"].(map[string]any)["620340100"] != "Albtraum" {
		t.Fatalf("expected German Nightmare -> Albtraum, got %#v", localizations["de"].(map[string]any)["names"].(map[string]any)["620340100"])
	}
	if localizations["ja"].(map[string]any)["names"].(map[string]any)["2999934837"] != "丸々ポテト" {
		t.Fatalf("expected Japanese Well-Rounded -> 丸々ポテト, got %#v", localizations["ja"].(map[string]any)["names"].(map[string]any)["2999934837"])
	}
	// Dirty-memory reuse / isolation test: mutating returned catalog must not corrupt subsequent calls.
	chars[0] = "corrupted"
	cat["character_names"].(map[string]any)["2999934837"] = "corrupted"
	names["620340100"] = "corrupted"
	localizations["de"].(map[string]any)["names"].(map[string]any)["620340100"] = "corrupted"
	fresh := Catalog()
	if fresh["difficulty_characters"].([]any)[0] != "character_well_rounded" {
		t.Fatal("catalog difficulty_characters was mutated across calls")
	}
	if fresh["character_names"].(map[string]any)["2999934837"] != "Well-Rounded" {
		t.Fatal("catalog character_names was mutated across calls")
	}
	if fresh["names"].(map[string]any)["620340100"] != "Nightmare" {
		t.Fatal("catalog names was mutated across calls")
	}
	if fresh["localizations"].(map[string]any)["de"].(map[string]any)["names"].(map[string]any)["620340100"] != "Albtraum" {
		t.Fatal("catalog localizations was mutated across calls")
	}
}

func TestApplyPreservesUnknownFieldsAndUpdatesNewFields(t *testing.T) {
	out, err := Apply([]byte(fixture), map[string]any{
		"characters_unlocked":     []any{9},
		"stats":                   map[string]any{"enemies_killed": float64(99), "chal_hourglass_quit_wave": true, "dig_sites_dug_up": float64(120), "whip_jungle_kills": float64(15)},
		"deactivated_update_data": []any{"update_1"},
		"inactive_mods":           []any{"mod_a"},
		"trophy_hunter_species":   []any{float64(42)},
		"read_announcements":      []any{"911c0470-00c1-4247-ac8a-3dc1024ee728"},
	})
	if err != nil {
		t.Fatal(err)
	}
	var doc map[string]any
	if err := json.Unmarshal(out, &doc); err != nil {
		t.Fatal(err)
	}
	if doc["unknown"].(map[string]any)["keep"] != true {
		t.Fatal("unknown field was not preserved")
	}
	if len(doc["characters_unlocked"].([]any)) != 1 {
		t.Fatal("collection was not replaced")
	}
	data := doc["data"].(map[string]any)
	if data["dig_sites_dug_up"] != float64(120) || data["whip_jungle_kills"] != float64(15) {
		t.Fatalf("new stats were not updated: %#v", data)
	}
	if len(data["trophy_hunter_species"].([]any)) != 1 {
		t.Fatal("trophy_hunter_species was not updated")
	}
	if len(doc["deactivated_update_data"].([]any)) != 1 || len(doc["inactive_mods"].([]any)) != 1 {
		t.Fatal("top-level arrays were not updated")
	}
}

func TestCollectionBoundariesAndInterleavedEdits(t *testing.T) {
	// 1. Empty boundary: N -> 0 -> 1 (including stat edit while collection is 0)
	stepZero, err := Apply([]byte(fixture), map[string]any{
		"characters_unlocked": []any{},
	})
	if err != nil {
		t.Fatalf("N -> 0 failed: %v", err)
	}
	whileZero, err := Apply(stepZero, map[string]any{
		"stats": map[string]any{"run_won": float64(5)},
	})
	if err != nil {
		t.Fatalf("edit while 0 failed: %v", err)
	}
	stepOne, err := Apply(whileZero, map[string]any{
		"characters_unlocked": []any{float64(2999934837)},
	})
	if err != nil {
		t.Fatalf("0 -> 1 failed: %v", err)
	}
	sumOne, err := Summary(stepOne)
	if err != nil {
		t.Fatal(err)
	}
	if sumOne["counts"].(map[string]any)["characters_unlocked"] != 1 {
		t.Fatalf("expected 1 character after 0 -> 1, got %#v", sumOne["counts"])
	}

	// 2. Capacity boundary: N -> MAX (all 294 known items) and MAX + 1 (custom item ID)
	cat := Catalog()
	maxItems := cat["collections"].(map[string]any)["items_unlocked"].([]any)
	atMax, err := Apply(stepOne, map[string]any{
		"items_unlocked": maxItems,
	})
	if err != nil {
		t.Fatalf("N -> MAX failed: %v", err)
	}
	sumMax, err := Summary(atMax)
	if err != nil {
		t.Fatal(err)
	}
	if sumMax["counts"].(map[string]any)["items_unlocked"] != 294 {
		t.Fatalf("expected 294 items at MAX, got %#v", sumMax["counts"])
	}
	maxPlusOne := append(append([]any{}, maxItems...), float64(999999999))
	atMaxPlusOne, err := Apply(atMax, map[string]any{
		"items_unlocked": maxPlusOne,
	})
	if err != nil {
		t.Fatalf("MAX -> MAX+1 failed: %v", err)
	}
	sumMaxPlusOne, err := Summary(atMaxPlusOne)
	if err != nil {
		t.Fatal(err)
	}
	if sumMaxPlusOne["counts"].(map[string]any)["items_unlocked"] != 295 {
		t.Fatalf("expected 295 items at MAX+1, got %#v", sumMaxPlusOne["counts"])
	}
}

func TestRejectsUnsupportedVersion(t *testing.T) {
	if _, err := Parse([]byte(`{"version":2}`)); err == nil {
		t.Fatal("expected version error")
	}
}

func TestRejectsNonNumericCollectionIDs(t *testing.T) {
	bad := []byte(`{"version":3,"characters_unlocked":["unsafe"],"consumables_unlocked":[],"items_unlocked":[],"upgrades_unlocked":[],"weapons_unlocked":[],"zones_unlocked":[],"data":{}}`)
	if _, err := Parse(bad); err == nil {
		t.Fatal("expected collection ID error")
	}
}

func TestRejectsInvalidNewArrays(t *testing.T) {
	if _, err := Apply([]byte(fixture), map[string]any{"deactivated_update_data": "not-an-array"}); err == nil {
		t.Fatal("expected error for non-array deactivated_update_data")
	}
	if _, err := Apply([]byte(fixture), map[string]any{"inactive_mods": "not-an-array"}); err == nil {
		t.Fatal("expected error for non-array inactive_mods")
	}
	if _, err := Apply([]byte(fixture), map[string]any{"trophy_hunter_species": "not-an-array"}); err == nil {
		t.Fatal("expected error for non-array trophy_hunter_species")
	}
}
