import { init, t, apply } from './i18n.js';

await init();
apply();
document.title = `${t('appName')} — ${t('privacyLink')}`;
