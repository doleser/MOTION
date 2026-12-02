'use strict';

// One view at a time, with keyboard navigation matching an accessible tab list.
const featureTabs = Array.from(document.querySelectorAll('[role="tab"]'));
const tabList = document.querySelector('[role="tablist"]');

function selectFeature(tab, focus = false) {
  for (const item of featureTabs) {
    const selected = item === tab;
    item.setAttribute('aria-selected', String(selected));
    item.tabIndex = selected ? 0 : -1;
    document.getElementById(item.getAttribute('aria-controls')).hidden = !selected;
  }
  if (focus) tab.focus();
}

for (const tab of featureTabs) {
  tab.addEventListener('click', () => selectFeature(tab));
  tab.addEventListener('keydown', (event) => {
    const index = featureTabs.indexOf(tab);
    let next = index;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = (index + 1) % featureTabs.length;
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = (index + featureTabs.length - 1) % featureTabs.length;
    else if (event.key === 'Home') next = 0;
    else if (event.key === 'End') next = featureTabs.length - 1;
    else return;
    event.preventDefault();
    selectFeature(featureTabs[next], true);
  });
}

const horizontalTabs = window.matchMedia('(max-width: 800px)');
function updateTabOrientation() {
  tabList.setAttribute('aria-orientation', horizontalTabs.matches ? 'horizontal' : 'vertical');
}
updateTabOrientation();
horizontalTabs.addEventListener('change', updateTabOrientation);

// Keep the optional prepared Expo-session link used by the usability study.
// Ordinary section navigation retains it; an invalid replacement clears it.
function isExpoSessionLink(value) {
  if (!value) return false;
  try {
    const url = new URL(value);
    const isExpoProtocol = url.protocol === 'exp:' || url.protocol === 'exps:';
    const isTunnel = /^[a-z0-9-]+\.exp\.direct$/i.test(url.hostname);
    const parts = url.hostname.split('.');
    const octets = parts.map(Number);
    const isIPv4 = parts.length === 4 &&
      parts.every((part) => /^\d{1,3}$/.test(part)) &&
      octets.every((part) => part >= 0 && part <= 255);
    const isPrivate = isIPv4 && (
      octets[0] === 10 ||
      (octets[0] === 192 && octets[1] === 168) ||
      (octets[0] === 172 && octets[1] >= 16 && octets[1] <= 31)
    );
    return isExpoProtocol && !url.username && !url.password && (isTunnel || isPrivate);
  } catch {
    return false;
  }
}

let sessionLink = null;
function updateLaunchLink() {
  const parameters = new URLSearchParams(window.location.hash.slice(1));
  if (parameters.has('expo') || !window.location.hash) {
    const candidate = parameters.get('expo');
    sessionLink = isExpoSessionLink(candidate) ? candidate : null;
  }
  const launch = document.getElementById('launch');
  if (sessionLink) launch.href = sessionLink;
  else launch.removeAttribute('href');
  document.getElementById('session-launch').hidden = !sessionLink;
}
updateLaunchLink();
window.addEventListener('hashchange', updateLaunchLink);
