async function initializeApp() {
  const versionElement = document.getElementById('app-version');

  try {
    const appInfo = await window.appApi.getAppInfo();
    versionElement.textContent = `Version ${appInfo.version}`;
  } catch (error) {
    versionElement.textContent = 'Unable to load app information';
    console.error('Failed to initialize app:', error);
  }
}

document.addEventListener('DOMContentLoaded', initializeApp);