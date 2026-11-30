(() => {
  const state = { raw: null, original: null, summary: null, difficulties: [], lang: 'en' };
  const $ = (id) => document.getElementById(id);
  const labels = { characters_unlocked: 'Characters', consumables_unlocked: 'Consumables', items_unlocked: 'Items', upgrades_unlocked: 'Upgrades', weapons_unlocked: 'Weapons', zones_unlocked: 'Zones', challenges_completed: 'Completed challenges' };
  const statLabels = { chal_hourglass_quit_wave: 'Hourglass quits', dig_sites_dug_up: 'Dig sites dug up', enemies_killed: 'Enemies killed', enemies_killed_far_away: 'Enemies killed far away', evil_mob_killed: 'Evil mobs killed', evil_mob_killed_by: 'Evil mobs killed by', fruit_eaten_full_hp: 'Fruit eaten at full HP', is_unlock_all_save: 'Unlock-all flag', materials_collected: 'Materials collected', run_started: 'Runs started', run_won: 'Runs won', steps_taken: 'Steps taken', trees_killed: 'Trees killed', whip_jungle_kills: 'Whip jungle kills' };
  const counterLabels = { items_bought: 'Item purchase counters', killed_enemies: 'Killed-enemy counters', killed_by_enemies: 'Killed-by-enemy counters' };
  const status = (message, error = false) => { $('status').textContent = message; $('status').classList.toggle('error', error); };
  const call = (name, ...args) => JSON.parse(window.brotatoWasm[name](...args));
  const defaultBestRecord = () => ({ difficulty_value: -1, enemy_damage: 1, enemy_health: 1, enemy_speed: 1, is_coop: false, nightmare_proj: 1, retries: 0, used_ban_count: 0, wave_number: -1 });
  const defaultZoneInfo = (zoneId) => ({ difficulty_selected_value: 0, max_difficulty_beaten: defaultBestRecord(), max_endless_wave_beaten: defaultBestRecord(), max_selectable_difficulty: 0, zone_id: zoneId });
  let ready;
  async function startWasm() { const go = new Go(); const result = await WebAssembly.instantiateStreaming(fetch('brotato.wasm'), go.importObject); go.run(result.instance); }
  ready = startWasm().catch(() => status('The WASM editor could not load. Run the build script and serve the web directory.', true));

  function localeCatalog() {
    const catalog = state.summary?.value?.catalog || {};
    const loc = catalog.localizations?.[state.lang] || {};
    return {
      names: loc.names || catalog.names || {},
      zoneNames: loc.zone_names || catalog.zone_names || {},
      charDisplay: loc.character_display_names || catalog.character_display_names || {},
      rawIds: catalog.internal_ids || {},
    };
  }

  function renderDifficulties() {
    const { charDisplay, zoneNames } = localeCatalog();
    $('difficulties').innerHTML = state.difficulties.flatMap((character, ci) => character.zones_difficulty_info.map((zone, zi) => {
      const cName = charDisplay[character.character_id] ? `${charDisplay[character.character_id]} (${character.character_id})` : character.character_id;
      const zName = zoneNames[String(zone.zone_id)] ? `${zone.zone_id} — ${zoneNames[String(zone.zone_id)]}` : zone.zone_id;
      return `<tr><th scope="row">${cName}</th><td>${zName}</td><td><input type="number" min="0" step="1" data-difficulty="${ci}:${zi}:selected" value="${zone.difficulty_selected_value}"></td><td><input type="number" min="0" step="1" data-difficulty="${ci}:${zi}:max" value="${zone.max_selectable_difficulty}"></td><td><input type="number" min="-1" step="1" data-difficulty="${ci}:${zi}:beaten_diff" value="${zone.max_difficulty_beaten.difficulty_value}"></td><td><input type="number" min="-1" step="1" data-difficulty="${ci}:${zi}:beaten_wave" value="${zone.max_difficulty_beaten.wave_number}"></td><td><input type="number" min="-1" step="1" data-difficulty="${ci}:${zi}:endless_diff" value="${zone.max_endless_wave_beaten.difficulty_value}"></td><td><input type="number" min="-1" step="1" data-difficulty="${ci}:${zi}:endless_wave" value="${zone.max_endless_wave_beaten.wave_number}"></td></tr>`;
    })).join('');
  }

  function syncDifficultiesFromDOM() {
    document.querySelectorAll('[data-difficulty]').forEach(input => {
      const [ci, zi, field] = input.dataset.difficulty.split(':');
      const zone = state.difficulties[ci]?.zones_difficulty_info?.[zi];
      if (!zone) return;
      const val = Number(input.value);
      if (field === 'selected') zone.difficulty_selected_value = val;
      else if (field === 'max') zone.max_selectable_difficulty = val;
      else if (field === 'beaten_diff') zone.max_difficulty_beaten.difficulty_value = val;
      else if (field === 'beaten_wave') zone.max_difficulty_beaten.wave_number = val;
      else if (field === 'endless_diff') zone.max_endless_wave_beaten.difficulty_value = val;
      else if (field === 'endless_wave') zone.max_endless_wave_beaten.wave_number = val;
    });
  }

  function ensureKnownDifficulties() {
    syncDifficultiesFromDOM();
    const catalog = state.summary.value.catalog;
    const byChar = new Map(state.difficulties.map(c => [c.character_id, c]));
    for (const charId of catalog.difficulty_characters) {
      let row = byChar.get(charId);
      if (!row) {
        row = { character_id: charId, zones_difficulty_info: [] };
        state.difficulties.push(row);
        byChar.set(charId, row);
      }
      const existingZones = new Set(row.zones_difficulty_info.map(z => z.zone_id));
      for (const zoneId of catalog.difficulty_zones) {
        if (!existingZones.has(zoneId)) row.zones_difficulty_info.push(defaultZoneInfo(zoneId));
      }
      row.zones_difficulty_info.sort((a, b) => a.zone_id - b.zone_id);
    }
    renderDifficulties();
  }

  function renderCounterPreview(key, obj) {
    const { names } = localeCatalog();
    const entries = Object.entries(obj || {});
    if (!entries.length) return 'No entries';
    return entries.map(([id, count]) => `${names[id] ? `${names[id]} (${id})` : id}: ${count}`).join(' · ');
  }

  function renderCollections(doc, checkedOverride = null) {
    const catalog = state.summary?.value?.catalog || {};
    const { names, zoneNames, rawIds } = localeCatalog();
    $('collections').innerHTML = Object.keys(labels).map(key => {
      const checkedSet = checkedOverride?.[key] || new Set(doc[key]);
      const knownIds = catalog?.collections?.[key] || [];
      const labelFor = (id) => key === 'zones_unlocked' ? zoneNames[String(id)] : names[String(id)];
      const allIds = [...new Set([...doc[key], ...knownIds])].sort((a, b) => {
        if (key === 'zones_unlocked') return a - b;
        const na = labelFor(a) || String(a), nb = labelFor(b) || String(b);
        return na.localeCompare(nb, state.lang.replace('_', '-'), { numeric: true }) || (a - b);
      });
      return `<div class="collection"><h3>${labels[key]}</h3><p>${checkedSet.size} / ${allIds.length} unlocked — toggle entries or select all known IDs</p><button type="button" data-action="all" data-key="${key}">Select all (${allIds.length})</button> <button type="button" class="secondary" data-action="none" data-key="${key}">Clear</button><div class="ids">${allIds.map((id, i) => {
        const name = labelFor(id);
        const internal = rawIds[String(id)];
        const text = name ? `${name} (${id})` : String(id);
        const title = [name, internal, id].filter(Boolean).join(' · ');
        return `<label title="${title}"><input type="checkbox" data-collection="${key}" data-id="${id}" data-index="${i}" ${checkedSet.has(id) ? 'checked' : ''}> ${text}</label>`;
      }).join('')}</div></div>`;
    }).join('');
  }

  function populateKnownCounters() {
    const catalog = state.summary.value.catalog;
    for (const key of Object.keys(counterLabels)) {
      const field = document.querySelector(`[data-counter="${key}"]`);
      const current = JSON.parse(field.value || '{}');
      for (const id of catalog.counter_ids[key] || []) {
        if (!(id in current)) current[id] = 1;
      }
      field.value = JSON.stringify(current, null, 2);
      const preview = document.querySelector(`[data-counter-preview="${key}"]`);
      if (preview) preview.textContent = renderCounterPreview(key, current);
    }
  }

  function render() {
    const doc = JSON.parse(state.raw), info = state.summary.value, counts = info.counts, catalog = info.catalog;
    state.difficulties = JSON.parse(JSON.stringify(doc.difficulties_unlocked));
    const totalLoaded = Object.values(counts).reduce((a, b) => a + b, 0);
    const totalKnown = Object.values(info.known_counts || {}).reduce((a, b) => a + b, 0);
    $('summary').textContent = `Save version ${info.version} · ${totalLoaded} loaded / ${totalKnown} known unlock & challenge entries · ${info.difficulties} character difficulty records`;
    renderCollections(doc);
    $('stats').innerHTML = Object.entries(info.stats).map(([key, value]) => typeof value === 'boolean'
      ? `<label class="stat"><span>${statLabels[key] || key}</span><input type="checkbox" data-stat="${key}" ${value ? 'checked' : ''}></label>`
      : `<label class="stat"><span>${statLabels[key] || key}</span><input type="number" min="0" step="1" value="${value}" data-stat="${key}"></label>`).join('');
    $('counters').innerHTML = Object.keys(counterLabels).map(key => {
      const knownLen = (catalog?.counter_ids?.[key] || []).length;
      return `<label class="wide-field"><span>${counterLabels[key]} (${Object.keys(doc[key]).length} loaded / ${knownLen} known)</span><textarea rows="4" data-counter="${key}">${JSON.stringify(doc[key], null, 2)}</textarea><div class="counter-preview" data-counter-preview="${key}">${renderCounterPreview(key, doc[key])}</div></label>`;
    }).join('');
    $('announcements').value = JSON.stringify(doc.read_announcements || [], null, 2);
    $('deactivated-update-data').value = JSON.stringify(doc.deactivated_update_data || [], null, 2);
    $('inactive-mods').value = JSON.stringify(doc.inactive_mods || [], null, 2);
    $('trophy-hunter-species').value = JSON.stringify(doc.data?.trophy_hunter_species || [], null, 2);
    renderDifficulties();
    $('editor').classList.remove('hidden');
  }

  async function load(file) {
    await ready;
    const raw = await file.text(), check = call('validate', raw);
    if (!check.ok) { state.raw = null; $('editor').classList.add('hidden'); status(check.value, true); return; }
    state.raw = raw; state.original = raw; state.summary = call('summary', raw); render(); status(`Loaded ${file.name}. Changes stay in memory until you download.`);
  }

  function edits() {
    syncDifficultiesFromDOM();
    const output = {};
    for (const key of Object.keys(labels)) output[key] = [...document.querySelectorAll(`[data-collection="${key}"]`)].filter(x => x.checked).map(x => Number(x.dataset.id));
    output.stats = {};
    document.querySelectorAll('[data-stat]').forEach(input => output.stats[input.dataset.stat] = input.type === 'checkbox' ? input.checked : Number(input.value));
    for (const key of Object.keys(counterLabels)) output[key] = JSON.parse(document.querySelector(`[data-counter="${key}"]`).value);
    output.read_announcements = JSON.parse($('announcements').value);
    output.deactivated_update_data = JSON.parse($('deactivated-update-data').value);
    output.inactive_mods = JSON.parse($('inactive-mods').value);
    output.trophy_hunter_species = JSON.parse($('trophy-hunter-species').value);
    output.difficulties_unlocked = state.difficulties;
    return output;
  }

  $('language').addEventListener('change', e => {
    state.lang = e.target.value;
    if (!state.raw) return;
    const doc = JSON.parse(state.raw), checkedOverride = {};
    for (const key of Object.keys(labels)) {
      checkedOverride[key] = new Set([...document.querySelectorAll(`[data-collection="${key}"]`)].filter(x => x.checked).map(x => Number(x.dataset.id)));
    }
    renderCollections(doc, checkedOverride);
    syncDifficultiesFromDOM();
    renderDifficulties();
    for (const key of Object.keys(counterLabels)) {
      const field = document.querySelector(`[data-counter="${key}"]`);
      const preview = document.querySelector(`[data-counter-preview="${key}"]`);
      if (field && preview) {
        try { preview.textContent = renderCounterPreview(key, JSON.parse(field.value || '{}')); } catch (_) {}
      }
    }
  });
  $('save-file').addEventListener('change', e => e.target.files[0] && load(e.target.files[0]));
  $('drop-zone').addEventListener('dragover', e => e.preventDefault());
  $('drop-zone').addEventListener('drop', e => { e.preventDefault(); e.dataTransfer.files[0] && load(e.dataTransfer.files[0]); });
  $('collections').addEventListener('click', e => { const button = e.target.closest('[data-action]'); if (!button) return; document.querySelectorAll(`[data-collection="${button.dataset.key}"]`).forEach(x => x.checked = button.dataset.action === 'all'); });
  $('counters').addEventListener('input', e => {
    const field = e.target.closest('[data-counter]');
    if (!field) return;
    const preview = document.querySelector(`[data-counter-preview="${field.dataset.counter}"]`);
    if (!preview) return;
    try { preview.textContent = renderCounterPreview(field.dataset.counter, JSON.parse(field.value || '{}')); } catch (_) {}
  });
  $('populate-counters').addEventListener('click', () => { try { populateKnownCounters(); status('Added missing known counter IDs.'); } catch (error) { status(`Counter JSON error: ${error.message}`, true); } });
  $('populate-difficulties').addEventListener('click', () => { ensureKnownDifficulties(); status('Populated all 74 characters across 3 zones.'); });
  $('max-difficulties').addEventListener('click', () => { ensureKnownDifficulties(); state.difficulties.forEach(c => c.zones_difficulty_info.forEach(z => { if (z.max_selectable_difficulty < 5) z.max_selectable_difficulty = 5; })); renderDifficulties(); status('Unlocked maximum selectable difficulty (5) for all characters and zones.'); });
  $('unlock-all').addEventListener('click', () => {
    document.querySelectorAll('[data-collection]').forEach(x => x.checked = true);
    ensureKnownDifficulties();
    state.difficulties.forEach(c => c.zones_difficulty_info.forEach(z => { if (z.max_selectable_difficulty < 5) z.max_selectable_difficulty = 5; }));
    renderDifficulties();
    try { populateKnownCounters(); } catch (_) {}
    status('Unlocked all known collections, difficulties (74×3), and counter IDs in memory.');
  });
  $('reset').addEventListener('click', () => { state.raw = state.original; state.summary = call('summary', state.raw); render(); status('Edits reset.'); });
  $('download').addEventListener('click', () => { try { const result = call('apply', state.raw, JSON.stringify(edits())); if (!result.ok) return status(result.value, true); const blob = new Blob([result.value], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'save_v3_0_edited.json'; link.click(); URL.revokeObjectURL(link.href); status('Downloaded a new save. The source file was not changed.'); } catch (error) { status(`Could not create save: ${error.message}`, true); } });
})();
