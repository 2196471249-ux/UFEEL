import { beginLifecycle } from './lifecycle';
import { bindStorageScope, removeLegacyModelKey, STORAGE_ERROR_EVENT } from '../storage';
import { mountSurface, mountThemeControls } from './surface.js';
import { mountComposer, mountComposerControls, initializeChatRunner, mountChatInput } from './composer.js';
import { initializeModelSettings } from './model.js';
import { initializePersonas, initializeMemoryContext } from './personas.js';
import { mountPersonaControls } from './persona-ui.js';
import { mountSettings, mountSettingsControls } from './settings.js';
import { mountPrivacy } from './privacy.js';
import { mountAccounts } from './account.js';
import { mountHistoryPanel, initializePanelSelection, mountPanelControls } from './panels.js';
import { initializeMoodAnalysis } from './mood.js';
import { initializeDiary } from './diary.js';
import { initializeReviewGears, mountReviewPanel } from './review.js';
import { mountTalkPanel } from './talk.js';
import { mountRelaxPanel } from './relax.js';
import { mountBook } from './book.js';

export function startExperience() {
  const endLifecycle = beginLifecycle();
  const unbindStorage = bindStorageScope();
  const warning = document.getElementById("storageWarning");
  const showStorageWarning = () => { if (warning) warning.hidden = false; };
  window.addEventListener(STORAGE_ERROR_EVENT, showStorageWarning);
  let unmountAccounts: (() => void) | undefined;
  const dispose = () => {
    unmountAccounts?.();
    window.removeEventListener(STORAGE_ERROR_EVENT, showStorageWarning);
    unbindStorage();
    endLifecycle();
  };
  try {
    removeLegacyModelKey();
    mountSurface();
    mountComposer();
    mountComposerControls();
    initializeModelSettings();
    initializePersonas();
    initializeMemoryContext();
    mountPersonaControls();
    initializeChatRunner();
    mountSettings();
    mountPrivacy();
    unmountAccounts = mountAccounts();
    mountHistoryPanel();
    initializeMoodAnalysis();
    initializeDiary();
    initializeReviewGears();
    initializePanelSelection();
    mountTalkPanel();
    mountReviewPanel();
    mountRelaxPanel();
    mountPanelControls();
    mountSettingsControls();
    mountChatInput();
    mountThemeControls();
    mountBook();
    return dispose;
  } catch (error) {
    dispose();
    throw error;
  }
}
