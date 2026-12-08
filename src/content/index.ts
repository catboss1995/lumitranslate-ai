import { getSettings, onSettingsChanged } from '../shared/storage';
import type { ApiResponse, TabRequest } from '../shared/types';
import { AIDrawerController } from './aiDrawer';
import { FloatingBallController } from './floatingBall';
import { InputTranslatorController } from './inputTranslator';
import { PageTranslatorController } from './pageTranslator';
import { SelectionPopupController } from './selectionPopup';
import { SHADOW_STYLES } from './styles';
import { SubtitleTranslatorController } from './subtitleTranslator';

const HOST_ID = 'lumitranslate-shadow-host';

async function bootstrap(): Promise<void> {
  if (document.getElementById(HOST_ID)) return;

  const host = document.createElement('div');
  host.id = HOST_ID;
  host.style.position = 'fixed';
  host.style.top = '0';
  host.style.left = '0';
  host.style.width = '0';
  host.style.height = '0';
  host.style.zIndex = '2147483647';
  host.style.pointerEvents = 'auto';

  const shadow = host.attachShadow({ mode: 'open' });
  const styleEl = document.createElement('style');
  styleEl.textContent = SHADOW_STYLES;
  shadow.appendChild(styleEl);

  (document.body || document.documentElement).appendChild(host);

  const settings = await getSettings();
  const selectionPopup = new SelectionPopupController(shadow, settings);
  const inputTranslator = new InputTranslatorController(shadow, settings);
  const pageTranslator = new PageTranslatorController(shadow, settings);
  const aiDrawer = new AIDrawerController(shadow, settings);
  const floatingBall = new FloatingBallController(
    shadow,
    pageTranslator,
    aiDrawer,
    settings
  );
  const subtitleTranslator = new SubtitleTranslatorController(settings);

  onSettingsChanged((nextSettings) => {
    selectionPopup.updateSettings(nextSettings);
    inputTranslator.updateSettings(nextSettings);
    pageTranslator.updateSettings(nextSettings);
    aiDrawer.updateSettings(nextSettings);
    floatingBall.updateSettings(nextSettings);
    subtitleTranslator.updateSettings(nextSettings);
  });

  chrome.runtime.onMessage.addListener(
    (message: TabRequest, _sender, sendResponse: (res: ApiResponse) => void) => {
      if (!message || typeof message !== 'object' || !('type' in message)) {
        return false;
      }

      switch (message.type) {
        case 'CONTENT_TRANSLATE_SELECTION': {
          void selectionPopup.translateCurrentSelection(message.text);
          sendResponse({ ok: true, data: true });
          return false;
        }

        case 'CONTENT_TRANSLATE_INPUT': {
          void inputTranslator.translateActiveInput();
          sendResponse({ ok: true, data: true });
          return false;
        }

        case 'CONTENT_TRANSLATE_IMAGE': {
          aiDrawer.openImageTranslation(message.imageUrl);
          sendResponse({ ok: true, data: true });
          return false;
        }

        case 'CONTENT_SUMMARIZE_PAGE': {
          aiDrawer.openPageSummary();
          sendResponse({ ok: true, data: true });
          return false;
        }

        case 'CONTENT_TOGGLE_PAGE_TRANSLATE': {
          void pageTranslator.toggle().then((status) => {
            sendResponse({ ok: true, data: status });
          });
          return true;
        }

        case 'CONTENT_SET_THEME': {
          const status = pageTranslator.setTheme(message.theme);
          sendResponse({ ok: true, data: status });
          return false;
        }

        case 'CONTENT_RESTORE_PAGE': {
          const status = pageTranslator.restore();
          sendResponse({ ok: true, data: status });
          return false;
        }

        case 'CONTENT_GET_PAGE_STATUS': {
          sendResponse({ ok: true, data: pageTranslator.getStatus() });
          return false;
        }

        default:
          return false;
      }
    }
  );
}

void bootstrap();
