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
