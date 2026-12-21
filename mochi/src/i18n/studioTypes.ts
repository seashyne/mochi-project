// Copy schema for the Studio domain
import type { StudioPublishTranslations } from './studioPublishTypes';

export interface StudioTranslations extends StudioPublishTranslations {
  typeMismatch: string;
  convertLuauLiteral: string;
  editorTitle: string;
  editorGlobals: string;
  editorBadge: string;
  lines: string;
  publishTitle: string;
  worldTitle: string;
  urlSlug: string;
  semanticVersion: string;
  description: string;
  publishBtn: string;
  publishing: string;
  uploadProgress: string;
  downloadBudget: string;
  downloadBudgetEmpty: string;
  assetsUnit: string;
  importModel: string;
  importModelHint: string;
  importingModel: string;
  importModelUnsupported: string;
  importModelFailed: string;
  publishedNotice: string;
  runTestBtn: string;
  testing: string;
  testSuccess: string;
  consoleTitle: string;
  languageLabel: string;
  expSettingsTitle: string;
  expSettingsTabBasic: string;
  expSettingsTabBasicDesc: string;
  expSettingsIdentityHeading: string;
  expSettingsNameLabel: string;
  expSettingsSlugLabel: string;
  expSettingsGenreLabel: string;
  expSettingsDescLabel: string;
  expSettingsDevicesHeading: string;
  expSettingsDeviceDesktop: string;
  expSettingsDeviceMobile: string;
  expSettingsDeviceTablet: string;
  expSettingsDeviceGamepad: string;
  expSettingsVersioningHintTitle: string;
  expSettingsVersioningHint: string;
  expSettingsOpenPublishBtn: string;
  expSettingsResetBtn: string;
  expSettingsCancelBtn: string;
  expSettingsSaveBtn: string;
  expSettingsSavingBtn: string;
  /** Label for a property whose value differs across the current selection. */
  propsMixed: string;
  /** Explanation shown when the selection disagrees on a shared value. */
  propsMixedTitle: string;
  /** Notice shown when several parts are selected, after the count. */
  propsSelectionParts: string;
  /** Word before the name of the part being edited in the selection notice. */
  propsSelectionEditing: string;
  /** Stand-in for the part name when the selection has no resolvable primary part. */
  propsSelectionPrimary: string;
  /** Hint that shared rows in the selection notice write to every selected part. */
  propsSelectionSyncHint: string;
  /** Title on the Studio sign-in gate shown to an unauthenticated visitor. */
  earnedCoins: string;
  objectPalette: string;
  componentCount: string;
  authGateTitle: string;
  /** Body copy on the Studio sign-in gate. */
  authGateSubtitle: string;
  /** Primary button on the Studio sign-in gate. */
  authGateSignIn: string;
  /** Secondary button on the Studio sign-in gate. */
  authGateSignUp: string;
  /** Footnote on the Studio sign-in gate naming the shared account session. */
  authGateNote: string;
  /** Studio marketplace panel copy. */
  marketLicenseCc0: string;
  marketLicenseFree: string;
  marketLicensePaid: string;
  marketSearchPlaceholder: string;
  marketSearchTitle: string;
  marketQuotaStorage: string;
  marketQuotaUploadsToday: string;
  marketLoading: string;
  marketEmpty: string;
  marketInsertTitle: string;
  marketUsed: string;
  marketCoins: string;
  marketErrorPurchase: string;
  marketErrorAccessId: string;
  marketErrorUrl: string;
}
