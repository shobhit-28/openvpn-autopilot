// Theme picker: swap the screenshot when a theme is chosen.
const shot = document.getElementById('theme-shot');
const themeName = document.getElementById('theme-name');
const buttons = document.querySelectorAll('#theme-groups button');

function shotFor(button) {
  return `assets/screens/${button.dataset.shot || `theme-${button.dataset.theme}`}.jpg`;
}

buttons.forEach((button) => {
  // Start loading on hover so the switch feels instant.
  button.addEventListener('pointerenter', () => { new Image().src = shotFor(button); }, { once: true });

  button.addEventListener('click', () => {
    buttons.forEach((other) => other.setAttribute('aria-pressed', String(other === button)));
    const name = button.textContent.trim();
    shot.classList.add('loading');
    shot.onload = () => shot.classList.remove('loading');
    shot.src = shotFor(button);
    shot.alt = `Autopilot in the ${name} theme`;
    themeName.textContent = name;
  });
});

// Menu bar demo: cycle through the three icon states.
const STATES = [
  { icon: 'on', status: 'VPN connected · Office', auto: 'Automation on', action: 'Disconnect', autoAction: 'Turn off automation' },
  { icon: 'paused', status: 'VPN disconnected · Office', auto: 'Automation paused', action: 'Connect', autoAction: 'Resume automation' },
  { icon: 'off', status: 'VPN disconnected · Home', auto: 'Automation on', action: 'Connect', autoAction: 'Turn off automation' }
];

const demo = {
  icon: document.getElementById('demo-icon'),
  status: document.getElementById('demo-status'),
  auto: document.getElementById('demo-auto'),
  action: document.getElementById('demo-action'),
  autoAction: document.getElementById('demo-auto-action')
};

let step = 0;

if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
  setInterval(() => {
    if (document.hidden) {
      return;
    }

    step = (step + 1) % STATES.length;
    const state = STATES[step];
    demo.icon.src = `assets/tray/tray-${state.icon}-dark@2x.png`;
    demo.status.textContent = state.status;
    demo.auto.textContent = state.auto;
    demo.action.textContent = state.action;
    demo.autoAction.textContent = state.autoAction;
  }, 2600);
}

// Download buttons: offer the build for this Mac's chip, with a link to the other one.
const BUILDS = {
  arm64: { file: 'OpenVPN-Autopilot-arm64.dmg', label: 'Apple Silicon Macs', other: 'x64', otherLabel: 'Intel Mac?' },
  x64: { file: 'OpenVPN-Autopilot-x64.dmg', label: 'Intel Macs', other: 'arm64', otherLabel: 'Apple Silicon Mac?' }
};
const DOWNLOAD_BASE = 'https://github.com/shobhit-28/openvpn-autopilot/releases/latest/download/';

/** 'arm64', 'x64', or null when the browser doesn't say. */
async function detectArch() {
  // Chrome, Edge, Brave and Arc report the architecture directly.
  try {
    const { architecture } = await navigator.userAgentData.getHighEntropyValues(['architecture']);
    if (architecture === 'arm') {
      return 'arm64';
    }
    if (architecture === 'x86') {
      return 'x64';
    }
  } catch { /* Not supported: Safari and Firefox. */ }

  // Otherwise the graphics chip gives it away, when the browser shows its name.
  try {
    const gl = document.createElement('canvas').getContext('webgl');
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : '';
    if (/Apple M\d/.test(renderer)) {
      return 'arm64';
    }
    if (/Intel|AMD|Radeon|NVIDIA/i.test(renderer)) {
      return 'x64';
    }
  } catch { /* No WebGL. */ }

  return null;
}

function offerBuild(arch) {
  const build = BUILDS[arch];
  document.querySelectorAll('a.download').forEach((link) => { link.href = DOWNLOAD_BASE + build.file; });
  document.querySelectorAll('.arch-note').forEach((note) => {
    note.firstChild.textContent = `For ${build.label} · `;
    const other = note.querySelector('.other-arch');
    other.href = DOWNLOAD_BASE + BUILDS[build.other].file;
    other.textContent = build.otherLabel;
  });
}

// Most Macs today are Apple Silicon, so that stays the default when the browser can't tell.
detectArch().then((arch) => offerBuild(arch || 'arm64'));
