(() => {
  const state = { raw: null, original: null, summary: null, difficulties: [], counters: null, lang: 'en' };
  const $ = (id) => document.getElementById(id);
  const labels = { characters_unlocked: 'Characters', consumables_unlocked: 'Consumables', items_unlocked: 'Items', upgrades_unlocked: 'Upgrades', weapons_unlocked: 'Weapons', zones_unlocked: 'Zones', challenges_completed: 'Completed challenges' };
  const statLabels = { chal_hourglass_quit_wave: 'Hourglass quits', dig_sites_dug_up: 'Dig sites dug up', enemies_killed: 'Enemies killed', enemies_killed_far_away: 'Enemies killed far away', evil_mob_killed: 'Evil mobs killed', evil_mob_killed_by: 'Evil mobs killed by', fruit_eaten_full_hp: 'Fruit eaten at full HP', is_unlock_all_save: 'Unlock-all flag', materials_collected: 'Materials collected', run_started: 'Runs started', run_won: 'Runs won', steps_taken: 'Steps taken', trees_killed: 'Trees killed', whip_jungle_kills: 'Whip jungle kills' };
  const enemyCounterLabels = { killed_enemies: 'Killed enemies', killed_by_enemies: 'Killed by enemies' };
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
      weaponTiers: catalog.weapon_tiers || {},
    };
  }

  function weaponTierIds(weaponId) {
    const { weaponTiers } = localeCatalog();
    const tiers = weaponTiers[String(weaponId)];
    return tiers && tiers.length ? tiers.map(String) : [String(weaponId)];
  }

  function weaponPurchaseState(weaponId) {
    const bought = state.counters?.items_bought || {};
    const tiers = weaponTierIds(weaponId);
    let purchased = false, total = 0;
    for (const tid of tiers) {
      if (tid in bought) {
        purchased = true;
        total += Number(bought[tid]) || 0;
      }
    }
    return { purchased, count: purchased ? Math.max(total, 0) : 1 };
  }

  function setWeaponPurchaseState(weaponId, purchased, countValue) {
    const bought = state.counters.items_bought;
    const tiers = weaponTierIds(weaponId);
    if (!purchased) {
      for (const tid of tiers) delete bought[tid];
      return;
    }
    const n = Math.max(0, Math.trunc(Number(countValue) || 0));
    const hadAny = tiers.some(tid => tid in bought);
    if (!hadAny) {
      bought[tiers[0]] = n;
      for (const tid of tiers.slice(1)) bought[tid] = 1;
    } else {
      bought[tiers[0]] = n;
    }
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

  function renderCollections(doc, checkedOverride = null) {
    const catalog = state.summary?.value?.catalog || {};
    const { names, zoneNames, rawIds } = localeCatalog();
    const bought = state.counters?.items_bought || {};
    $('collections').innerHTML = Object.keys(labels).map(key => {
      const checkedSet = checkedOverride?.[key] || new Set(doc[key]);
      const knownIds = catalog?.collections?.[key] || [];
      const hasPurchase = key === 'items_unlocked' || key === 'weapons_unlocked';
      const labelFor = (id) => key === 'zones_unlocked' ? zoneNames[String(id)] : names[String(id)];
      const allIds = [...new Set([...doc[key], ...knownIds])].sort((a, b) => {
        if (key === 'zones_unlocked') return a - b;
        const na = labelFor(a) || String(a), nb = labelFor(b) || String(b);
        return na.localeCompare(nb, state.lang.replace('_', '-'), { numeric: true }) || (a - b);
      });
      let boughtCount = 0;
      if (key === 'items_unlocked') boughtCount = allIds.filter(id => String(id) in bought).length;
      else if (key === 'weapons_unlocked') boughtCount = allIds.filter(id => weaponPurchaseState(id).purchased).length;
      const summaryLine = hasPurchase
        ? `${checkedSet.size} / ${allIds.length} unlocked · ${boughtCount} / ${allIds.length} purchased`
        : `${checkedSet.size} / ${allIds.length} unlocked — toggle entries or select all known IDs`;
      const extraActions = hasPurchase
        ? ` <button type="button" class="secondary" data-action="buy-all" data-key="${key}">Buy all</button> <button type="button" class="secondary" data-action="buy-none" data-key="${key}">Clear bought</button><div class="purchase-legend"><span>Unlocked</span><span>Purchased &amp; count</span></div>`
        : '';
      return `<div class="collection${hasPurchase ? ' collection-wide' : ''}"><h3>${labels[key]}</h3><p>${summaryLine}</p><div class="card-actions"><button type="button" data-action="all" data-key="${key}">Select all (${allIds.length})</button> <button type="button" class="secondary" data-action="none" data-key="${key}">Clear</button>${extraActions}</div><div class="ids${hasPurchase ? ' ids-purchasable' : ''}">${allIds.map((id, i) => {
        const name = labelFor(id);
        const internal = rawIds[String(id)];
        const text = name ? `${name} (${id})` : String(id);
        const title = [name, internal, id].filter(Boolean).join(' · ');
        if (!hasPurchase) {
          return `<label title="${title}"><input type="checkbox" data-collection="${key}" data-id="${id}" data-index="${i}" ${checkedSet.has(id) ? 'checked' : ''}> ${text}</label>`;
        }
        const isItem = key === 'items_unlocked';
        const pState = isItem
          ? { purchased: String(id) in bought, count: String(id) in bought ? bought[String(id)] : 1 }
          : weaponPurchaseState(id);
        const kind = isItem ? 'item' : 'weapon';
        return `<div class="purchasable-row" title="${title}"><label class="unlock-cell"><input type="checkbox" data-collection="${key}" data-id="${id}" data-index="${i}" ${checkedSet.has(id) ? 'checked' : ''}> <span>${text}</span></label><div class="purchase-cell"><label title="Purchased"><input type="checkbox" data-bought-check="${kind}" data-id="${id}" ${pState.purchased ? 'checked' : ''}><span>Bought</span></label><input type="number" min="0" step="1" aria-label="${text} times purchased" data-bought-count="${kind}" data-id="${id}" value="${pState.count}" ${pState.purchased ? '' : 'disabled'}></div></div>`;
      }).join('')}</div></div>`;
    }).join('');
  }

  function renderEnemyCounters(doc) {
    const catalog = state.summary?.value?.catalog || {};
    const { names, rawIds } = localeCatalog();
    $('counters').innerHTML = Object.keys(enemyCounterLabels).map(key => {
      const current = state.counters?.[key] || {};
      const knownIds = (catalog?.counter_ids?.[key] || []).map(Number);
      const loadedIds = Object.keys(doc[key] || {}).map(Number);
      const allIds = [...new Set([...loadedIds, ...knownIds, ...Object.keys(current).map(Number)])].sort((a, b) => {
        const na = names[String(a)] || String(a), nb = names[String(b)] || String(b);
        return na.localeCompare(nb, state.lang.replace('_', '-'), { numeric: true }) || (a - b);
      });
      const activeCount = allIds.filter(id => String(id) in current).length;
      const countLabel = key === 'killed_enemies' ? 'Kills' : 'Deaths';
      return `<div class="collection collection-wide"><h3>${enemyCounterLabels[key]}</h3><p>${activeCount} / ${allIds.length} enemies recorded</p><div class="card-actions"><button type="button" data-counter-action="all" data-key="${key}">Select all (${allIds.length})</button> <button type="button" class="secondary" data-counter-action="none" data-key="${key}">Clear</button><div class="purchase-legend"><span>Enemy</span><span>Recorded &amp; ${countLabel.toLowerCase()}</span></div></div><div class="ids ids-purchasable">${allIds.map(id => {
        const sid = String(id);
        const name = names[sid];
        const internal = rawIds[sid];
        const text = name ? `${name} (${sid})` : sid;
        const title = [name, internal, sid].filter(Boolean).join(' · ');
        const recorded = sid in current;
        const count = recorded ? current[sid] : 1;
        return `<div class="purchasable-row" title="${title}"><label class="unlock-cell"><input type="checkbox" data-enemy-check="${key}" data-id="${sid}" ${recorded ? 'checked' : ''}> <span>${text}</span></label><div class="purchase-cell"><span class="muted">${countLabel}</span><input type="number" min="0" step="1" aria-label="${text} ${countLabel.toLowerCase()}" data-enemy-count="${key}" data-id="${sid}" value="${count}" ${recorded ? '' : 'disabled'}></div></div>`;
      }).join('')}</div></div>`;
    }).join('');
  }

  function populateKnownCounters() {
    const catalog = state.summary.value.catalog;
    for (const key of ['items_bought', 'killed_enemies', 'killed_by_enemies']) {
      const current = state.counters[key];
      for (const id of catalog.counter_ids[key] || []) {
        if (!(id in current)) current[id] = 1;
      }
    }
    const doc = JSON.parse(state.raw), checkedOverride = {};
    for (const key of Object.keys(labels)) {
      checkedOverride[key] = new Set([...document.querySelectorAll(`[data-collection="${key}"]`)].filter(x => x.checked).map(x => Number(x.dataset.id)));
    }
    renderCollections(doc, checkedOverride);
    renderEnemyCounters(doc);
  }

  function render() {
    const doc = JSON.parse(state.raw), info = state.summary.value, counts = info.counts;
    state.difficulties = JSON.parse(JSON.stringify(doc.difficulties_unlocked));
    state.counters = {
      items_bought: JSON.parse(JSON.stringify(doc.items_bought || {})),
      killed_enemies: JSON.parse(JSON.stringify(doc.killed_enemies || {})),
      killed_by_enemies: JSON.parse(JSON.stringify(doc.killed_by_enemies || {})),
    };
    const totalLoaded = Object.values(counts).reduce((a, b) => a + b, 0);
    const totalKnown = Object.values(info.known_counts || {}).reduce((a, b) => a + b, 0);
    $('summary').textContent = `Save version ${info.version} · ${totalLoaded} loaded / ${totalKnown} known unlock & challenge entries · ${info.difficulties} character difficulty records`;
    renderCollections(doc);
    $('stats').innerHTML = Object.entries(info.stats).map(([key, value]) => typeof value === 'boolean'
      ? `<label class="stat"><span>${statLabels[key] || key}</span><input type="checkbox" data-stat="${key}" ${value ? 'checked' : ''}></label>`
      : `<label class="stat"><span>${statLabels[key] || key}</span><input type="number" min="0" step="1" value="${value}" data-stat="${key}"></label>`).join('');
    renderEnemyCounters(doc);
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
    output.items_bought = state.counters.items_bought;
    output.killed_enemies = state.counters.killed_enemies;
    output.killed_by_enemies = state.counters.killed_by_enemies;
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
    renderEnemyCounters(doc);
    syncDifficultiesFromDOM();
    renderDifficulties();
  });
  $('save-file').addEventListener('change', e => e.target.files[0] && load(e.target.files[0]));
  $('drop-zone').addEventListener('dragover', e => e.preventDefault());
  $('drop-zone').addEventListener('drop', e => { e.preventDefault(); e.dataTransfer.files[0] && load(e.dataTransfer.files[0]); });
  $('collections').addEventListener('click', e => {
    const button = e.target.closest('[data-action]');
    if (!button) return;
    const { action, key } = button.dataset;
    if (action === 'all' || action === 'none') {
      document.querySelectorAll(`[data-collection="${key}"]`).forEach(x => x.checked = action === 'all');
      return;
    }
    if (action === 'buy-all' || action === 'buy-none') {
      const buy = action === 'buy-all';
      const kind = key === 'items_unlocked' ? 'item' : 'weapon';
      document.querySelectorAll(`[data-bought-check="${kind}"]`).forEach(box => {
        box.checked = buy;
        const id = box.dataset.id;
        const countInput = document.querySelector(`[data-bought-count="${kind}"][data-id="${id}"]`);
        if (countInput) {
          countInput.disabled = !buy;
          if (buy && Number(countInput.value) < 1) countInput.value = '1';
        }
        if (kind === 'item') {
          if (buy) state.counters.items_bought[id] = Math.max(1, Math.trunc(Number(countInput?.value) || 1));
          else delete state.counters.items_bought[id];
        } else {
          setWeaponPurchaseState(id, buy, Math.max(1, Math.trunc(Number(countInput?.value) || 1)));
        }
      });
    }
  });
  $('collections').addEventListener('change', e => {
    const check = e.target.closest('[data-bought-check]');
    if (check) {
      const kind = check.dataset.boughtCheck, id = check.dataset.id;
      const countInput = document.querySelector(`[data-bought-count="${kind}"][data-id="${id}"]`);
      if (countInput) countInput.disabled = !check.checked;
      const count = Math.max(0, Math.trunc(Number(countInput?.value) || 1));
      if (kind === 'item') {
        if (check.checked) state.counters.items_bought[id] = count;
        else delete state.counters.items_bought[id];
      } else {
        setWeaponPurchaseState(id, check.checked, count);
      }
      return;
    }
    const countInput = e.target.closest('[data-bought-count]');
    if (countInput) {
      const kind = countInput.dataset.boughtCount, id = countInput.dataset.id;
      const count = Math.max(0, Math.trunc(Number(countInput.value) || 0));
      countInput.value = String(count);
      const box = document.querySelector(`[data-bought-check="${kind}"][data-id="${id}"]`);
      if (box) box.checked = true;
      countInput.disabled = false;
      if (kind === 'item') state.counters.items_bought[id] = count;
      else setWeaponPurchaseState(id, true, count);
    }
  });
  $('counters').addEventListener('click', e => {
    const button = e.target.closest('[data-counter-action]');
    if (!button) return;
    const { counterAction, key } = button.dataset;
    const select = counterAction === 'all';
    document.querySelectorAll(`[data-enemy-check="${key}"]`).forEach(box => {
      box.checked = select;
      const id = box.dataset.id;
      const countInput = document.querySelector(`[data-enemy-count="${key}"][data-id="${id}"]`);
      if (countInput) {
        countInput.disabled = !select;
        if (select && Number(countInput.value) < 1) countInput.value = '1';
      }
      if (select) state.counters[key][id] = Math.max(1, Math.trunc(Number(countInput?.value) || 1));
      else delete state.counters[key][id];
    });
  });
  $('counters').addEventListener('change', e => {
    const check = e.target.closest('[data-enemy-check]');
    if (check) {
      const key = check.dataset.enemyCheck, id = check.dataset.id;
      const countInput = document.querySelector(`[data-enemy-count="${key}"][data-id="${id}"]`);
      if (countInput) countInput.disabled = !check.checked;
      if (check.checked) state.counters[key][id] = Math.max(0, Math.trunc(Number(countInput?.value) || 1));
      else delete state.counters[key][id];
      return;
    }
    const countInput = e.target.closest('[data-enemy-count]');
    if (countInput) {
      const key = countInput.dataset.enemyCount, id = countInput.dataset.id;
      const count = Math.max(0, Math.trunc(Number(countInput.value) || 0));
      countInput.value = String(count);
      const box = document.querySelector(`[data-enemy-check="${key}"][data-id="${id}"]`);
      if (box) box.checked = true;
      countInput.disabled = false;
      state.counters[key][id] = count;
    }
  });
  $('populate-counters').addEventListener('click', () => { populateKnownCounters(); status('Recorded all known purchase and enemy counter IDs.'); });
  $('populate-difficulties').addEventListener('click', () => { ensureKnownDifficulties(); status('Populated all 74 characters across 3 zones.'); });
  $('max-difficulties').addEventListener('click', () => { ensureKnownDifficulties(); state.difficulties.forEach(c => c.zones_difficulty_info.forEach(z => { if (z.max_selectable_difficulty < 5) z.max_selectable_difficulty = 5; })); renderDifficulties(); status('Unlocked maximum selectable difficulty (5) for all characters and zones.'); });
  $('unlock-all').addEventListener('click', () => {
    document.querySelectorAll('[data-collection]').forEach(x => x.checked = true);
    ensureKnownDifficulties();
    state.difficulties.forEach(c => c.zones_difficulty_info.forEach(z => { if (z.max_selectable_difficulty < 5) z.max_selectable_difficulty = 5; }));
    renderDifficulties();
    populateKnownCounters();
    status('Unlocked all known collections, difficulties (74×3), and counter IDs in memory.');
  });
  $('reset').addEventListener('click', () => { state.raw = state.original; state.summary = call('summary', state.raw); render(); status('Edits reset.'); });
  $('download').addEventListener('click', () => { try { const result = call('apply', state.raw, JSON.stringify(edits())); if (!result.ok) return status(result.value, true); const blob = new Blob([result.value], { type: 'application/json' }); const link = document.createElement('a'); link.href = URL.createObjectURL(blob); link.download = 'save_v3_0_edited.json'; link.click(); URL.revokeObjectURL(link.href); status('Downloaded a new save. The source file was not changed.'); } catch (error) { status(`Could not create save: ${error.message}`, true); } });
})();
