import { AppLanguage } from "./types.js";

export const TRANSLATIONS = {
  de: {
    pageTitle: "FreeDrive",
    pageDescription:
      "Minimalistische Driving-PWA mit sichtbarer OSM-Karte, Speed-HUD und Spotify-Zugriff.",
    mapLabel: "Karte",
    speedHudLabel: "Geschwindigkeitsanzeige",
    settingsButton: "Einstellungen",
    spotifyButton: "Spotify öffnen",
    viewButton: "Kartenmodus wählen",
    settingsTitle: "Einstellungen",
    settingsDescription:
      "Passe Sprache, Erscheinungsbild und Netzwerkquellen an.",
    languageLabel: "Sprache",
    appearanceLabel: "Design",
    appearanceHelp:
      "Automatisch aktiviert dunkel nach Sonnenuntergang und deaktiviert es nach Sonnenaufgang.",
    overpassLabel: "Overpass API Endpoint",
    overpassHelp: "Wird für Tempolimit-Abfragen verwendet.",
    overpassClientIdLabel: "Overpass Client ID",
    overpassClientSecretLabel: "Overpass Client Secret",
    overpassCredentialsHelp:
      "Optional. Wird als CF Access Header für authentifizierte Overpass-Anfragen gesendet.",
    speedWarningLabel: "Tempolimit-Warnung",
    speedWarningEnabledLabel:
      "Warnen, wenn über dem Tempolimit gefahren wird",
    speedWarningOffsetLabel: "km/h über Tempolimit",
    estimateSpeedLimitLabel: "Tempolimit schaetzen",
    estimateSpeedLimitEnabledLabel:
      "Fehlende Tempolimits anhand des Strassentyps schaetzen",
    estimateSpeedLimitHelp:
      "Verwendet deutsche Standardwerte, wenn OSM kein Tempolimit liefert.",
    terrainEnabledLabel: "3D-Gelände",
    terrainEnabledHelp: "Zeigt Höhenunterschiede und Hügel für jeden Kartenmodus an.",
    buildingsEnabledLabel: "3D-Gebäude",
    buildingsEnabledHelp: "Zeigt Gebäude als 3D-Extrusionen an.",
    speedWarningHelp:
      "Wenn aktiviert, startet die Warnung beim gewählten Wert zwischen 0 und 100 km/h.",
    preferredViewLabel: "Standard-Kartenmodus",
    optionLanguageDe: "Deutsch",
    optionLanguageEn: "Englisch",
    optionAppearanceLight: "Hell",
    optionAppearanceDark: "Dunkel",
    optionAppearanceDevice: "Gerätestandard",
    optionAppearanceAutomatic: "Automatisch",
    optionViewDetailed: "Detailliert",
    optionViewFocus: "Fokus",
    optionViewMinimalLight: "Minimal Light",
    optionViewMinimalDark: "Minimal Dark",
    optionViewDetailedCopy: "Mit Labels, Icons und allen Details",
    optionViewFocusCopy: "Nur das Wichtigste fürs Autofahren",
    optionViewMinimalLightCopy: "Minimale 3D Kartenansicht bei Tag",
    optionViewMinimalDarkCopy: "Minimale 3D Kartenansicht bei Nacht",
    authLogin: "Anmelden",
    authLoginTitle: "Anmelden",
    authRegisterTitle: "Konto erstellen",
    authEmail: "E-Mail",
    authPassword: "Passwort",
    authDisplayName: "Anzeigename",
    authCreateAccount: "Konto erstellen",
    authLoading: "Wird geladen...",
    authSignUpPrompt: "Noch kein Konto? Registrieren",
    authLoginPrompt: "Bereits ein Konto? Anmelden",
    authAccountCreated: "Konto erfolgreich erstellt. Du bist jetzt angemeldet.",
    accountLogout: "Abmelden",
    accountDelete: "Konto löschen",
    accountSignIn: "Anmelden / Registrieren",
    accountSettingsSync: "Einstellungen synchronisieren",
    accountSettingsSyncDescription:
      "Deine Einstellungen werden auf allen Geraeten synchronisiert.",
    accountLanguage: "Sprache",
    accountAppearance: "Design",
    accountMapStyle: "Kartenmodus",
    accountSpeedWarning: "Tempolimit-Warnung",
    accountEstimateSpeedLimit: "Tempolimit schaetzen",
    accountSpeedWarningOffset: "Warnschwelle",
    accountOverpassEndpoint: "Overpass API Endpoint",
    accountOverpassClientId: "Overpass Client ID",
    accountOverpassClientSecret: "Overpass Client Secret",
    accountConnectedAccounts: "Verknüpfte Konten",
    accountConnected: "Verbunden",
    accountChangeProfilePicture: "Profilbild ändern",
    accountRemoveProfilePicture: "Profilbild entfernen",
    accountDeleteTitle: "Konto löschen?",
    accountDeleteMessage:
      "Dein Konto und synchronisierte Einstellungen werden daürhaft gelöscht. Diese Aktion kann nicht rückgaengig gemacht werden.",
    accountCancel: "Abbrechen",
    accountDeleteConfirm: "Konto löschen",
  },
  en: {
    pageTitle: "FreeDrive",
    pageDescription:
      "Minimal driving PWA with a visible OSM map, speed HUD, and Spotify access.",
    mapLabel: "Map",
    speedHudLabel: "Speed display",
    settingsButton: "Settings",
    spotifyButton: "Open Spotify",
    viewButton: "Choose map mode",
    settingsTitle: "Settings",
    settingsDescription: "Adjust language, appearance, and network sources.",
    languageLabel: "Language",
    appearanceLabel: "Appearance",
    appearanceHelp:
      "Automatic enables dark mode after sunset and disables it after sunrise.",
    overpassLabel: "Overpass API endpoint",
    overpassHelp: "Used for speed limit lookups.",
    overpassClientIdLabel: "Overpass client ID",
    overpassClientSecretLabel: "Overpass client secret",
    overpassCredentialsHelp:
      "Optional. Sent as CF Access headers for authenticated Overpass requests.",
    speedWarningLabel: "Speed warning",
    speedWarningEnabledLabel:
      "Warn when driving above the speed limit",
    speedWarningOffsetLabel: "km/h above speed limit",
    estimateSpeedLimitLabel: "Estimate speed limit",
    estimateSpeedLimitEnabledLabel:
      "Estimate missing speed limits from the road type",
    estimateSpeedLimitHelp:
      "Uses German road-type defaults when OSM has no explicit speed limit.",
    terrainEnabledLabel: "3D terrain",
    terrainEnabledHelp: "Shows elevation differences and hills in every map mode.",
    buildingsEnabledLabel: "3D buildings",
    buildingsEnabledHelp: "Shows buildings as 3D extrusions.",
    speedWarningHelp:
      "If enabled, the warning starts at the selected offset between 0 and 100 km/h.",
    preferredViewLabel: "Default map mode",
    optionLanguageDe: "German",
    optionLanguageEn: "English",
    optionAppearanceLight: "Light",
    optionAppearanceDark: "Dark",
    optionAppearanceDevice: "Device default",
    optionAppearanceAutomatic: "Automatic",
    optionViewDetailed: "Detailed",
    optionViewFocus: "Focus",
    optionViewMinimalLight: "Minimal Light",
    optionViewMinimalDark: "Minimal Dark",
    optionViewDetailedCopy: "Labels, icons, and full map detail",
    optionViewFocusCopy: "Only what matters while driving",
    optionViewMinimalLightCopy: "Minimal 3D map for daytime",
    optionViewMinimalDarkCopy: "Minimal 3D map for nighttime",
    authLogin: "Login",
    authLoginTitle: "Login",
    authRegisterTitle: "Create Account",
    authEmail: "Email",
    authPassword: "Password",
    authDisplayName: "Display Name",
    authCreateAccount: "Create Account",
    authLoading: "Loading...",
    authSignUpPrompt: "Don't have an account? Sign up",
    authLoginPrompt: "Already have an account? Login",
    authAccountCreated: "Account created successfully. You are now logged in.",
    accountLogout: "Logout",
    accountDelete: "Delete Account",
    accountSignIn: "Sign In / Register",
    accountSettingsSync: "Settings Sync",
    accountSettingsSyncDescription:
      "Your preferences are synced across all devices",
    accountLanguage: "Language",
    accountAppearance: "Appearance",
    accountMapStyle: "Map Style",
    accountSpeedWarning: "Speed Warning",
    accountEstimateSpeedLimit: "Speed-limit estimation",
    accountSpeedWarningOffset: "Warning threshold",
    accountOverpassEndpoint: "Overpass API endpoint",
    accountOverpassClientId: "Overpass client ID",
    accountOverpassClientSecret: "Overpass client secret",
    accountConnectedAccounts: "Connected Accounts",
    accountConnected: "Connected",
    accountChangeProfilePicture: "Change profile picture",
    accountRemoveProfilePicture: "Remove profile picture",
    accountDeleteTitle: "Delete account?",
    accountDeleteMessage:
      "This permanently deletes your account and synced settings. This action cannot be undone.",
    accountCancel: "Cancel",
    accountDeleteConfirm: "Delete account",
  },
} satisfies Record<AppLanguage, Record<string, string>>;

export type TranslationKey = keyof (typeof TRANSLATIONS)["en"];

export function getCurrentLanguage(): AppLanguage {
  try {
    const settings = JSON.parse(
      window.localStorage.getItem("freedrive.settings") || "{}",
    ) as { language?: AppLanguage };
    return settings.language === "de" ? "de" : "en";
  } catch {
    return "en";
  }
}

export function t(key: TranslationKey): string {
  return TRANSLATIONS[getCurrentLanguage()][key];
}
