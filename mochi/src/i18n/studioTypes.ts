// Copy schema for the Studio domain
import type { StudioPublishTranslations } from './studioPublishTypes';

export interface StudioTranslations extends StudioPublishTranslations {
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
}
