const $ = (id) => document.getElementById(id);
const t = (key) => window.BrightdeskI18n.t(key);
// True the first time Database opens, before anybody has chosen a language.
let firstLanguageChoice = false;
const defaults = {
  database: { title: 'My database' }
};
const fullCatalog = window.BrightdeskAppCatalog || [];
const launchAppId = window.brightdesk.launchAppId || null;
const catalog = fullCatalog;
const installableCatalog = catalog.filter(item => item.availability === 'available');
const state = {
  app: launchAppId || 'database', view: 'workspace', docs: structuredClone(defaults),
  ribbonTab: 'home',
  installedApps: [], setupComplete: false,
  languageCatalog: [], installedLanguagePacks: [], spellCheckerLanguages: [], usesNativeMacSpellChecker: false,
  displayLanguage: 'en-AU', proofingLanguage: 'en-AU',
  installedDictionaries: [], dictionaryCatalogue: [], selectedDictionary: localStorage.getItem('brightdesk-selected-dictionary') || '',
  languageCatalogue: [], computerLanguages: null, computerLanguage: null, fontFamilies: [], typingFont: localStorage.getItem('brightdesk-typing-font') || ''
};
const commonJsonStorage = window.BrightdeskCommonLibs;
if (!commonJsonStorage) throw new Error('Brightdesk common storage helper was not loaded.');

function clone(value) { return commonJsonStorage.cloneJsonValue(value); }
function activeDoc() { return state.docs[state.app]; }
function setStatus(message) {
  if (window.BrightdeskFrame?.isStarted()) window.BrightdeskFrame.showMessage(message);
  else $('save-status').textContent = message;
}
function persist() {
  // The separate Brightdesk Database window has the AutoSave switch. Everywhere else changes are always saved.
  if (window.BrightdeskFrame?.isStarted()) return window.BrightdeskFrame.changed();
  return storeDocuments();
}
function storeDocuments() {
  try {
    commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-docs-v3', state.docs);
    setStatus('Saved on this device');
    return true;
  } catch (error) { setStatus('Could not save locally'); console.error(error); return false; }
}
function loadLocal() {
  try {
    const stored = commonJsonStorage.readJsonValue(localStorage, 'brightdesk-docs-v3', { fallbackKeys: ['brightdesk-docs-v2'], fallbackValue: null });
    if (stored && typeof stored === 'object') state.docs = { ...clone(defaults), ...stored };
    const appSetup = commonJsonStorage.readJsonValue(localStorage, 'brightdesk-app-setup-v1', { fallbackValue: null });
    if (appSetup && Array.isArray(appSetup.installedApps)) {
      state.installedApps = launchAppId ? [launchAppId] : appSetup.installedApps.filter(id => installableCatalog.some(item => item.id === id));
      state.setupComplete = launchAppId ? true : appSetup.setupComplete === true && state.installedApps.length > 0;
    } else {
      // Fresh installs start with every app that is already bundled in Brightdesk.
      // Users should not have to complete a second app-selection wizard after setup.
      state.installedApps = launchAppId ? [launchAppId] : installableCatalog.map(item => item.id);
      state.setupComplete = state.installedApps.length > 0;
      if (!launchAppId) saveAppSetup();
    }
    if (launchAppId) { state.app = launchAppId; state.view = 'workspace'; }
    else if (!installedApp(state.app)) state.app = state.installedApps[0] || 'database';
    firstLanguageChoice = !localStorage.getItem('brightdesk-display-language');
    state.displayLanguage = localStorage.getItem('brightdesk-display-language') || 'en-AU';
    state.proofingLanguage = localStorage.getItem('brightdesk-proofing-language') || state.displayLanguage;
  } catch (error) { console.warn('Local project or app settings could not be read.', error); state.installedApps = [launchAppId]; state.setupComplete = true; state.app = launchAppId; state.view = 'workspace'; }
}
function saveAppSetup() {
  commonJsonStorage.writeJsonValue(localStorage, 'brightdesk-app-setup-v1', { installedApps: state.installedApps, setupComplete: state.setupComplete });
}
function installedApp(id) { return state.installedApps.includes(id); }

function renderRibbonTabs() {
  const tabs = $('ribbon-tabs'); tabs.innerHTML = '';
  const productTabs = window.BrightdeskFrame?.isStarted() ? window.BrightdeskProductWindow.tabs : [['home', t('ribbon.home')]];
  productTabs.forEach(([tabKey, tab]) => {
    const button = document.createElement('button'); button.className = 'ribbon-tab'; button.textContent = tab;
    button.setAttribute('role', 'tab'); button.setAttribute('aria-selected', String(state.ribbonTab === tabKey));
    button.classList.toggle('active', state.ribbonTab === tabKey);
    button.addEventListener('click', () => { state.ribbonTab = tabKey; renderToolbar(); }); tabs.append(button);
  });
}
function renderToolbar() {
  const toolbar = $('toolbar'); toolbar.innerHTML = ''; renderRibbonTabs();
  if (!window.BrightdeskFrame?.isStarted()) return;
  toolbar.hidden = false;
  $('ribbon-tabs').hidden = false;
  window.BrightdeskProductWindow.renderRibbon(toolbar, state.ribbonTab);
}

function installedPack(code) { return state.installedLanguagePacks.find(pack => pack.code === code) || null; }
function proofingPack() { return installedPack(state.proofingLanguage) || installedPack(state.displayLanguage) || installedPack('en-AU'); }

// The records and the names somebody gave tables, fields, queries, forms, reports and macros.
function wordsInDatabase() {
  const found = new Set();
  const add = item => { if (typeof item === 'string' && item.trim()) found.add(item.trim()); };
  const walk = (value, every) => {
    if (Array.isArray(value)) return value.forEach(item => (typeof item === 'string' ? add(item) : walk(item, every)));
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (typeof item === 'string') { if (every || /^(name|title|label|caption|text|description|about|heading)$/.test(key)) add(item); }
      else walk(item, every || key === 'values');
    }
  };
  walk(window.BrightdeskDatabaseUI?.database?.(), false);
  return found;
}
function showDisplayLanguage() {
  window.BrightdeskI18n.setPacks(state.installedLanguagePacks, state.displayLanguage);
  const pack = installedPack(state.displayLanguage);
  const english = installedPack('en-AU')?.translations || {};
  // Labels such as Bold come from the language pack itself, so their English names are read from there.
  const names = Object.entries(pack?.translations || {}).filter(([key]) => /^(?:common|ribbon)\./.test(key) && english[key]);
  window.BrightdeskWindowWords.setWords(pack?.windowWords, Object.fromEntries(names.map(([key, shown]) => [shown, english[key]])), wordsInDatabase);
  // If the window ever stops, the message about it is in the same language.
  void window.brightdesk?.setWindowLanguage?.(state.displayLanguage)?.catch(error => console.warn('The window language could not be kept.', error));
}
// The language of this computer sets the menus, spelling, dictation and typing font the first time
// Database opens. Only this computer's own settings are read, and nothing is sent anywhere. A setting the
// person changes themselves is remembered and never changed by this again.
const DICTATION_LANGUAGE_KEY = 'brightdesk-dictation-language';
const TYPING_FONT_KEY = 'brightdesk-typing-font';
const languageDetection = () => window.BrightdeskLanguageDetection;
function dictationLanguageCodes() {
  // The list of dictation languages is there only in a copy whose Dictate offers more than English.
  const listed = window['BrightdeskDictationLanguages']?.LANGUAGES;
  return Array.isArray(listed) && listed.length ? listed.map(language => language.code) : ['en'];
}
function spellingLanguageCodes() {
  // macOS checks spelling itself in the language of the text. Elsewhere only the dictionaries on this computer count.
  if (state.usesNativeMacSpellChecker) return state.languageCatalog.map(pack => pack.code);
  return state.installedDictionaries.map(item => item.locale);
}
async function readFontFamilies() {
  if (!window.brightdeskFonts) return [];
  try {
    // The font list on this computer. Reading it never uses the network.
    const { value } = await window.brightdeskFonts.call('getLibrary', {});
    return Array.isArray(value?.families) ? value.families : [];
  } catch { return []; }
}
function languageName(tag) {
  if (!tag) return '';
  // The language and its way of writing, without the place: "Welsh", not "Welsh (United Kingdom)".
  try { const locale = new Intl.Locale(tag); tag = locale.script ? `${locale.language}-${locale.script}` : locale.language; } catch { /* Keep the tag as it is. */ }
  try { return new Intl.DisplayNames([state.displayLanguage, 'en'], { type: 'language' }).of(tag) || tag; }
  catch { return state.languageCatalogue?.find(item => item.tag === tag)?.name || tag; }
}
function applyTypingFont() {
  document.getElementById('bd-typing-font-style')?.remove();
  document.body.classList.remove('bd-typing-font');
  // Only a font that is already on this computer. A font that needs a download is never loaded by this.
  if (!state.typingFont || !state.fontFamilies.some(item => item.family === state.typingFont && item.status === 'ready')) return;
  const usual = getComputedStyle(document.body).fontFamily;
  const style = document.createElement('style'); style.id = 'bd-typing-font-style';
  // Text the person types. Text that already has its own font keeps it.
  style.textContent = `.bd-typing-font :is([contenteditable="true"], textarea, input[type="text"], input:not([type])) { font-family: "${state.typingFont.replace(/["\\<>{};]/g, '')}", ${usual}; }`;
  document.head.append(style);
  document.body.classList.add('bd-typing-font');
}
function changeTypingFont(family, byPerson = true) {
  const ready = !family || state.fontFamilies.some(item => item.family === family && item.status === 'ready');
  if (!ready) return;
  state.typingFont = family || '';
  if (state.typingFont) localStorage.setItem(TYPING_FONT_KEY, state.typingFont); else localStorage.removeItem(TYPING_FONT_KEY);
  if (byPerson) languageDetection().markChosen(localStorage, 'font');
  applyTypingFont();
  renderLanguageManager();
}
async function useSpellingLanguage(code) {
  const pack = languageDetection().matchTag([code], state.languageCatalog.map(item => item.code));
  if (pack) {
    if (!installedPack(pack)) await window.brightdesk.installLanguagePack(pack);
    await refreshLanguageData();
    await changeProofingLanguage(pack, false);
  }
  // The exact dictionary, such as British rather than American English, when it is on this computer.
  if (state.installedDictionaries.some(item => item.locale === code)) {
    state.selectedDictionary = code;
    localStorage.setItem('brightdesk-selected-dictionary', code);
  }
}
async function followComputerLanguage({ again = false, fonts = true } = {}) {
  if (launchAppId !== 'database') return;
  const detection = languageDetection();
  if (again) { detection.followComputerAgain(localStorage); localStorage.removeItem(DICTATION_LANGUAGE_KEY); localStorage.removeItem(TYPING_FONT_KEY); state.typingFont = ''; }
  if (!detection.needsDetection(localStorage)) return;
  // Somebody who used Database before this change already has the languages they want. Keep them.
  if (!firstLanguageChoice && !again) {
    for (const setting of detection.SETTINGS) detection.markChosen(localStorage, setting);
  }
  const chosen = detection.readChosen(localStorage);
  if (localStorage.getItem(DICTATION_LANGUAGE_KEY)) chosen.dictation = true;
  const computer = state.computerLanguages || { languages: [...(navigator.languages || [navigator.language])], region: '' };
  const result = detection.detectLanguageChoices({
    systemLanguages: computer.languages, region: computer.region, catalogue: state.languageCatalogue,
    menuLanguages: state.languageCatalog.map(pack => pack.code), spellingLanguages: spellingLanguageCodes(),
    dictationLanguages: dictationLanguageCodes(), fontFamilies: state.fontFamilies
  });
  state.computerLanguage = result;
  const changes = detection.applyDetected(result, chosen);
  if (changes.menu && changes.menu !== state.displayLanguage) await changeDisplayLanguage(changes.menu, false);
  // Without a dictionary here, the text is still marked as written in the computer's language, as before.
  const textLanguage = changes.spelling || (!chosen.spelling && !result.menu.fallback ? result.menu.code : null);
  if (textLanguage) await useSpellingLanguage(textLanguage);
  if (changes.dictation) localStorage.setItem(DICTATION_LANGUAGE_KEY, changes.dictation);
  // Before the fonts are listed there is no font to choose yet. The next call finishes the job.
  if (!fonts) return;
  if (changes.font) changeTypingFont(changes.font, false);
  detection.markDetected(localStorage, result);
}
function renderComputerLanguageStatus() {
  const result = state.computerLanguage;
  const notes = [];
  if (result) {
    const name = languageName(result.language || result.detected);
    if (result.menu.fallback) notes.push(t('language.menuFallback').replace('{name}', name));
    if (!result.dictation.available) notes.push(t('language.dictationUnavailable').replace('{name}', name));
  }
  $('computer-language-status').textContent = notes.join(' ');
}
function renderTypingFontSetting() {
  const select = $('typing-font'); if (!select) return;
  select.innerHTML = '';
  select.append(new Option(t('language.typingFontUsual'), ''));
  const language = languageDetection().matchTag([state.proofingLanguage, state.displayLanguage], (state.languageCatalogue || []).map(item => item.tag));
  const writingSystems = state.languageCatalogue?.find(item => item.tag === language)?.writingSystems || ['Latin'];
  const suits = family => family.status === 'ready' && Array.isArray(family.scripts) && writingSystems.every(system => family.scripts.includes(system));
  const families = state.fontFamilies.filter(family => suits(family) || family.family === state.typingFont);
  for (const family of families) select.append(new Option(family.family, family.family));
  select.value = state.typingFont || '';
  const { suggestion } = languageDetection().fontFor(writingSystems, state.fontFamilies, language);
  $('typing-font-status').textContent = suggestion ? t('language.fontSuggestion').replace('{name}', languageName(language)).replace('{name2}', suggestion) : '';
}
async function refreshLanguageData() {
  const data = await window.brightdesk.listLanguagePacks();
  state.languageCatalog = data.available || [];
  state.installedLanguagePacks = data.installed || [];
  state.spellCheckerLanguages = data.spellCheckerLanguages || [];
  state.usesNativeMacSpellChecker = data.usesNativeMacSpellChecker === true;
  state.languageCatalogue = Array.isArray(data.catalogue) ? data.catalogue : [];
  if (data.computer) state.computerLanguages = data.computer;
  if (!installedPack(state.displayLanguage)) state.displayLanguage = 'en-AU';
  if (!installedPack(state.proofingLanguage)) state.proofingLanguage = state.displayLanguage;
  showDisplayLanguage();

  try { await window.brightdesk.setProofingLanguage(state.proofingLanguage); } catch (error) { console.warn('Could not configure the proofing dictionary.', error); }
  localStorage.setItem('brightdesk-display-language', state.displayLanguage);
  localStorage.setItem('brightdesk-proofing-language', state.proofingLanguage);
}
function languageCard(pack, installed) {
  const card = document.createElement('article'); card.className = 'app-card language-card';
  const header = document.createElement('div'); header.className = 'app-card-header';
  const icon = document.createElement('span'); icon.className = 'language-code-mark'; icon.textContent = pack.code.split('-')[0].toUpperCase();
  const heading = document.createElement('div'); heading.className = 'app-card-heading';
  const name = document.createElement('b'); name.textContent = pack.name;
  const subtitle = document.createElement('small'); subtitle.textContent = `${pack.nativeName} · ${pack.code}`;
  heading.append(name, subtitle); header.append(icon, heading);
  const description = document.createElement('p'); description.textContent = installed ? t('language.installed') : t('language.install');
  const footer = document.createElement('div'); footer.className = 'app-card-footer';
  const stateLabel = document.createElement('span'); stateLabel.className = installed ? 'app-state installed' : 'app-state';
  stateLabel.textContent = pack.code === 'en-AU' ? 'Default · protected' : (installed ? 'Installed · protected' : ''); footer.append(stateLabel);
  if (installed) {
    // Installed language resources are bundled catalogue data and remain read-only.
  } else {
    const install = document.createElement('button'); install.className = 'primary small-action'; install.textContent = t('language.install');
    install.addEventListener('click', () => installLanguagePack(pack.code)); footer.append(install);
  }
  card.append(header, description, footer); return card;
}
function renderLanguageManager() {
  const installedGrid = $('installed-language-grid'), availableGrid = $('available-language-grid');
  installedGrid.innerHTML = ''; availableGrid.innerHTML = '';
  const display = $('display-language'), proofing = $('proofing-language');
  display.innerHTML = ''; proofing.innerHTML = '';
  const displayPlaceholder = document.createElement('option'); displayPlaceholder.value = ''; displayPlaceholder.textContent = t('language.selectDisplay'); display.append(displayPlaceholder);
  const proofingPlaceholder = document.createElement('option'); proofingPlaceholder.value = ''; proofingPlaceholder.textContent = t('language.selectProofing'); proofing.append(proofingPlaceholder);
  // All languages are in the list. Choosing one that is not installed yet installs it.
  for (const pack of [...state.languageCatalog].sort((left, right) => left.nativeName.localeCompare(right.nativeName))) {
    const displayOption = document.createElement('option'); displayOption.value = pack.code; displayOption.textContent = pack.nativeName; displayOption.lang = pack.code; display.append(displayOption);
  }
  for (const pack of state.installedLanguagePacks) {
    const proofingOption = document.createElement('option'); proofingOption.value = pack.code; proofingOption.textContent = `${pack.nativeName} (${pack.code})`; proofing.append(proofingOption);
    installedGrid.append(languageCard(pack, true));
  }
  display.value = state.displayLanguage; proofing.value = state.proofingLanguage;
  const installedCodes = new Set(state.installedLanguagePacks.map(pack => pack.code));
  state.languageCatalog.filter(pack => !installedCodes.has(pack.code)).forEach(pack => availableGrid.append(languageCard(pack, false)));
  if (!availableGrid.children.length) {
    const empty = document.createElement('p'); empty.className = 'language-empty'; empty.textContent = t('language.allInstalled'); availableGrid.append(empty);
  }
  $('proofing-status').textContent = state.usesNativeMacSpellChecker ? t('language.proofingNative') : (state.spellCheckerLanguages.includes(proofingPack()?.proofingCode || state.proofingLanguage) ? t('language.proofingSupported') : t('language.proofingUnavailable'));
  renderTypingFontSetting();
  renderComputerLanguageStatus();
  window.BrightdeskI18n.localizeStaticElements($('language-manager'));
  renderDictionaryManager();
}
async function refreshDictionaries() {
  const [installed, catalogue] = await Promise.all([
    window.brightdesk.listDictionaries(),
    window.brightdesk.listDictionaryCatalogue()
  ]);
  state.installedDictionaries = installed;
  state.dictionaryCatalogue = catalogue;
  if (!state.installedDictionaries.some(item => item.locale === state.selectedDictionary)) {
    const matching = state.installedDictionaries.find(item => item.locale.toLowerCase() === state.proofingLanguage.toLowerCase());
    state.selectedDictionary = matching?.locale || state.installedDictionaries[0]?.locale || '';
  }
  localStorage.setItem('brightdesk-selected-dictionary', state.selectedDictionary);
}
function renderDictionaryManager() {
  const grid = $('installed-dictionary-grid');
  const select = $('proofing-dictionary');
  if (!grid || !select) return;
  grid.innerHTML = ''; select.innerHTML = '';
  const placeholder = document.createElement('option'); placeholder.value = '';
  placeholder.textContent = state.installedDictionaries.length ? 'Choose a spelling dictionary' : 'No dictionaries installed';
  select.append(placeholder);
  for (const item of state.installedDictionaries) {
    const option = document.createElement('option'); option.value = item.locale;
    option.textContent = `${item.nativeName} (${item.locale})`; select.append(option);
    const card = document.createElement('article'); card.className = 'app-card language-card';
    const header = document.createElement('div'); header.className = 'app-card-header';
    const mark = document.createElement('span'); mark.className = 'language-code-mark'; mark.textContent = item.locale.split('-')[0].toUpperCase();
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = `${item.nativeName} · ${item.locale}`;
    heading.append(name, subtitle); header.append(mark, heading);
    const description = document.createElement('p'); description.textContent = `Licence: ${item.license} · Engine: ${item.engine}`;
    const source = document.createElement('small'); source.className = 'dictionary-source'; source.textContent = `Source: ${item.sourceUrl}`;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const status = document.createElement('span'); status.className = 'app-state installed'; status.textContent = 'Installed · protected'; footer.append(status);
    card.append(header, description, source, footer); grid.append(card);
  }
  select.value = state.selectedDictionary;
  $('dictionary-status').textContent = state.installedDictionaries.length
    ? `${state.installedDictionaries.length} spelling dictionary/dictionaries installed and available offline. The built-in OS spell checker remains available too.`
    : 'No additional dictionaries are installed. The built-in OS spell checker remains available; additional dictionary files are supplied only through official Brightdesk updates.';
  renderAvailableDictionaryCatalogue();
  renderToolbar();
}

function renderAvailableDictionaryCatalogue() {
  const grid = $('available-dictionary-grid');
  const search = $('dictionary-search');
  const count = $('dictionary-catalogue-count');
  if (!grid || !search || !count) return;
  const query = search.value.trim().toLocaleLowerCase();
  const matching = state.dictionaryCatalogue.filter(item =>
    `${item.name} ${item.nativeName} ${item.locale} ${item.license}`.toLocaleLowerCase().includes(query)
  );
  const visible = query ? matching.slice(0, 30) : matching.slice(0, 18);
  grid.innerHTML = '';
  count.textContent = query
    ? `${matching.length} matching catalogue entries${matching.length > visible.length ? ` · showing first ${visible.length}` : ''}`
    : `Showing ${visible.length} of ${matching.length} catalogue entries. Search to find more.`;

  for (const item of visible) {
    const card = document.createElement('article'); card.className = 'app-card language-card';
    const header = document.createElement('div'); header.className = 'app-card-header';
    const mark = document.createElement('span'); mark.className = 'language-code-mark'; mark.textContent = item.locale.split('-')[0].toUpperCase();
    const heading = document.createElement('div'); heading.className = 'app-card-heading';
    const name = document.createElement('b'); name.textContent = item.name;
    const subtitle = document.createElement('small'); subtitle.textContent = `${item.nativeName} · ${item.locale}`;
    heading.append(name, subtitle); header.append(mark, heading);
    const description = document.createElement('p'); description.textContent = `Licence: ${item.license} · Compatibility: Hunspell subset; advanced rules may need review`;
    const source = document.createElement('small'); source.className = 'dictionary-source'; source.textContent = `Source: ${item.upstream} · revision ${item.upstreamRevision.slice(0, 8)}`;
    const footer = document.createElement('div'); footer.className = 'app-card-footer';
    const status = document.createElement('span'); status.className = item.installed ? 'app-state installed' : 'app-state';
    status.textContent = item.installed ? 'Installed' : 'Not included in this build'; footer.append(status);
    card.append(header, description, source, footer); grid.append(card);
  }
  if (!visible.length) {
    const empty = document.createElement('p'); empty.className = 'language-empty'; empty.textContent = 'No dictionaries match that search.'; grid.append(empty);
  }
}

// What "Check spelling" reads: the words this person wrote.
function currentDocumentText() { return [...wordsInDatabase()].join('\n'); }
async function checkCurrentDocumentSpelling() {
  const locale = state.selectedDictionary;
  if (!locale) { $('dictionary-status').textContent = 'Choose or install a spelling dictionary first.'; return; }
  try {
    const result = await window.brightdesk.checkSpelling({ locale, text: currentDocumentText() });
    const issues = result.misspellings || [];
    $('dictionary-status').textContent = issues.length
      ? `${issues.length} possible misspelling(s) found using ${locale}.`
      : `No possible misspellings found using ${locale}.`;
    if (!issues.length) { alert(`Spelling check complete. No possible misspellings were found using ${locale}.`); return; }
    const lines = issues.slice(0, 40).map(item => `${item.word} (${item.occurrences})${item.suggestions.length ? ` — Suggestions: ${item.suggestions.join(', ')}` : ''}`);
    const extra = issues.length > 40 ? `\n…and ${issues.length - 40} more.` : '';
    const capped = result.truncated ? '\nOnly the first 200 unique words are shown.' : '';
    alert(`Possible spelling issues (${locale}):\n\n${lines.join('\n')}${extra}${capped}\n\nThis check reports suggestions only; it does not change your document.`);
  } catch (error) { $('dictionary-status').textContent = `Spell check failed: ${error.message}`; }
}
async function openLanguageManager() {
  state.view = 'languages';
  try { await refreshLanguageData(); await refreshDictionaries(); } catch (error) { console.error(error); $('language-status').textContent = error.message; }
  render();
}
async function installLanguagePack(code) {
  try {
    await window.brightdesk.installLanguagePack(code);
    await refreshLanguageData(); render(); $('language-status').textContent = t('language.packInstalled');
  } catch (error) { $('language-status').textContent = error.message; }
}
async function changeDisplayLanguage(code, byPerson = true) {
  if (!state.languageCatalog.some(pack => pack.code === code)) return;
  if (byPerson) window.BrightdeskLanguageDetection.markChosen(localStorage, 'menu');
  if (!installedPack(code)) {
    try { await window.brightdesk.installLanguagePack(code); }
    catch (error) { renderLanguageManager(); $('language-status').textContent = error.message; return; }
  }
  state.displayLanguage = code; localStorage.setItem('brightdesk-display-language', code);
  await refreshLanguageData();
  render();
}
async function changeProofingLanguage(code, byPerson = true) {
  if (!installedPack(code)) return;
  if (byPerson) window.BrightdeskLanguageDetection.markChosen(localStorage, 'spelling');
  state.proofingLanguage = code; localStorage.setItem('brightdesk-proofing-language', code);
  const languageBase = code.split('-')[0].toLowerCase();
  const matchingDictionary = state.installedDictionaries.find(item => item.locale.toLowerCase() === code.toLowerCase()) ||
    state.installedDictionaries.find(item => item.locale.split('-')[0].toLowerCase() === languageBase);
  state.selectedDictionary = matchingDictionary ? matchingDictionary.locale : '';
  localStorage.setItem('brightdesk-selected-dictionary', state.selectedDictionary);
  const dictionarySelect = $('proofing-dictionary');
  if (dictionarySelect) dictionarySelect.value = state.selectedDictionary;
  try {
    const result = await window.brightdesk.setProofingLanguage(code);
    $('proofing-status').textContent = state.usesNativeMacSpellChecker ? t('language.proofingNative') : (result?.supported ? t('language.proofingSupported') : t('language.proofingUnavailable'));
  } catch (error) { $('proofing-status').textContent = error.message; }
}

function render() {
  window.BrightdeskI18n.localizeStaticElements();
  const languages = state.view === 'languages';
  $('language-manager').hidden = !languages;
  $('workspace').hidden = languages;
  $('top-actions').hidden = languages;
  if (languages) {
    $('save-status').textContent = t('language.title'); renderLanguageManager();
  } else {
    $('doc-title').value = activeDoc().title || defaults.database.title;
    $('database-wrap').hidden = false;
    document.querySelector('.document-bar').hidden = true;
    window.BrightdeskDatabaseUI.render();
    renderToolbar();
  }
  $('manage-languages').classList.toggle('active', languages);
}

$('manage-languages').addEventListener('click',openLanguageManager);
$('manage-voice-conversion').addEventListener('click', async () => {
  const button = $('manage-voice-conversion');
  button.disabled = true;
  try {
    await window.brightdesk.openVoiceConversion();
  } catch (error) {
    alert('Brightdesk Voice could not open: ' + (error?.message || 'conversion-failed'));
  } finally {
    button.disabled = false;
  }
});
$('display-language').addEventListener('change',event=>changeDisplayLanguage(event.target.value));
$('proofing-language').addEventListener('change',event=>changeProofingLanguage(event.target.value));
$('typing-font').addEventListener('change',event=>changeTypingFont(event.target.value));
$('follow-computer-language').addEventListener('click',async()=>{
  try { await followComputerLanguage({ again: true }); } catch (error) { console.warn('The language of this computer could not be used.', error); }
  render();
});
$('dictionary-search').addEventListener('input',renderAvailableDictionaryCatalogue);
$('proofing-dictionary').addEventListener('change',event=>{state.selectedDictionary=event.target.value;localStorage.setItem('brightdesk-selected-dictionary',state.selectedDictionary);renderToolbar();});
$('check-current-document').addEventListener('click',checkCurrentDocumentSpelling);
$('back-to-apps').addEventListener('click',()=>{state.view='workspace';render();});
$('doc-title').addEventListener('change',()=>{activeDoc().title=$('doc-title').value;persist();});
function setUpdateMessage(message, loading = false) {
  const msg = $('update-message');
  msg.hidden = false;
  if (!loading) {
    msg.textContent = message;
    return;
  }
  const spinner = document.createElement('span');
  spinner.className = 'bd-motion-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  spinner.textContent = '◌';
  msg.replaceChildren(spinner, document.createTextNode(' ' + message));
}

$('updates-button').addEventListener('click', async () => {
  setUpdateMessage(t('common.updateChecking'), true);
  try {
    const result = await window.brightdesk.checkForUpdates();
    if (!result?.ok) setUpdateMessage(result?.message || 'Update checks are not configured yet.');
  } catch (error) {
    setUpdateMessage(`Update check failed: ${error.message}`);
  }
});
window.brightdesk.onUpdateState?.(updateState => {
  const loading = updateState.status === 'checking' || updateState.status === 'downloading';
  setUpdateMessage(updateState.message, loading);
  if (updateState.status === 'available') {
    setUpdateMessage(updateState.message);
    const button = document.createElement('button');
    button.className = 'text-button';
    button.textContent = t('common.downloadUpdate');
    button.onclick = async () => {
      button.disabled = true;
      try {
        const result = await window.brightdesk.downloadUpdate();
        if (!result?.ok) {
          button.disabled = false;
          setUpdateMessage(result?.message || 'The update could not be downloaded.');
        }
      } catch (error) {
        button.disabled = false;
        setUpdateMessage(`The update could not be downloaded: ${error.message}`);
      }
    };
    $('update-message').append(' ', button);
  }
  if (updateState.status === 'downloaded') {
    const button = document.createElement('button');
    button.className = 'text-button';
    button.textContent = t('common.restartInstall');
    button.onclick = () => window.brightdesk.installUpdate();
    $('update-message').append(' ', button);
  }
});
loadLocal();
if (launchAppId === 'database') window.BrightdeskProductWindow.start();
(async()=>{
  try {
    const version = await window.brightdesk.getVersion();
    if (version) { $('version-label').textContent = `Version ${version}`; $('footer-version').textContent = `Brightdesk ${version}`; }
  } catch (error) { console.warn('The desktop version could not be read.', error); }
  try { await refreshLanguageData(); } catch(error) { console.error('Language packs could not be loaded.',error); }
  try { await refreshDictionaries(); } catch(error) { console.error('Spelling dictionaries could not be loaded.',error); }
  try { await followComputerLanguage({ fonts: false }); } catch (error) { console.warn('The language of this computer could not be used.', error); }
  // Draw the work before waiting for the fonts. Listing them can take many seconds, and until the work is drawn
  // there is nothing to type in.
  render();
  state.fontFamilies = await readFontFamilies();
  applyTypingFont();
  try { await followComputerLanguage(); } catch (error) { console.warn('The language of this computer could not be used.', error); }
  // The work is already on screen, and drawing it again would interrupt someone who is typing.
  if (state.view !== 'workspace') render();
  if (launchAppId === 'database') {
    window.brightdesk.onFileWaiting(() => void window.BrightdeskFrame.openWaitingFile());
    await window.BrightdeskFrame.openWaitingFile();
  }
})();
