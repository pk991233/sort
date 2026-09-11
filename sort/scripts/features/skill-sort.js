const rows = [
  ["ath"],
  ["acr", "slt", "ste"],
  ["arc", "his", "inv", "nat", "rel"],
  ["ani", "ins", "med", "prc", "sur"],
  ["dec", "itm", "prf", "per"]
];

const orderMap = new Map(rows.flat().map((key, index) => [key, index]));
const containerSelector = '[data-nest-id="attributes_skills"] .tah-actions[data-part="actions"]';
const actionSelector = ':scope > .tah-action[data-part="action"]';
const observerOptions = {
  childList: true,
  subtree: true,
  attributes: true,
  attributeFilter: ["data-action-id", "data-nest-id"]
};

let observer = null;
let timer = null;
const pending = new Set();

export function registerSkillSort() {
  if (observer || !document.body) return;
  observer = new MutationObserver(records => {
    collectChanges(records);
    scheduleSort();
  });
  observer.observe(document.body, observerOptions);
  document.querySelectorAll(containerSelector).forEach(container => pending.add(container));
  scheduleSort();
}

export function unregisterSkillSort() {
  observer?.disconnect();
  observer = null;
  clearTimeout(timer);
  timer = null;
  pending.clear();
}

function collectChanges(records) {
  for (const record of records) {
    const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
    const container = target?.closest(containerSelector);
    if (container) pending.add(container);

    // Discover newly created HUDs without searching the entire page again.
    for (const node of record.addedNodes ?? []) collectContainers(node);
    if (record.type === "attributes" && record.attributeName === "data-nest-id") {
      collectContainers(target);
    }
  }
}

function collectContainers(node) {
  if (node?.nodeType !== 1) return;
  if (node.matches(containerSelector)) pending.add(node);
  node.querySelectorAll(containerSelector).forEach(container => pending.add(container));
}

function scheduleSort() {
  // A bounded delay batches HUD updates; unrelated or continuous changes cannot reset it.
  if (timer !== null || pending.size === 0) return;
  timer = setTimeout(flushSorts, 150);
}

function flushSorts() {
  timer = null;
  if (!observer) return;
  collectChanges(observer.takeRecords());
  observer.disconnect();
  const containers = [...pending];
  pending.clear();
  try {
    for (const container of containers) {
      if (container.isConnected && container.matches(containerSelector)) sortSkills(container);
    }
  } finally {
    // Ignore our own DOM moves, and always restore observation even if sorting fails.
    observer.observe(document.body, observerOptions);
  }
}

function sortSkills(container) {
  const actions = [...container.querySelectorAll(actionSelector)];
  const items = actions.map(action => ({
    action,
    key: action.querySelector("button.tah-action-button[data-action-id]")?.dataset.actionId
  }));
  const sorted = [...items].sort((a, b) =>
    (orderMap.get(a.key) ?? Infinity) - (orderMap.get(b.key) ?? Infinity)
  );

  if (actions.length === 0) {
    delete container.dataset.sortGrouped;
    return;
  }

  if (sorted.some((item, index) => item.action !== actions[index])) {
    for (const { action } of sorted) container.appendChild(action);
  }

  // Derive positions from the same groups as the order. Missing skills leave no gaps.
  let gridRow = 1;
  for (const group of rows) {
    const members = sorted.filter(item => group.includes(item.key));
    members.forEach((item, index) => {
      setPosition(item.action, gridRow + Math.floor(index / 5), index % 5 + 1);
    });
    gridRow += Math.ceil(members.length / 5);
  }

  // Unknown/custom skills stay visible, in their original relative order, after standard skills.
  for (const item of sorted.filter(item => !orderMap.has(item.key))) {
    setPosition(item.action, gridRow++, "1 / -1");
  }
  container.dataset.sortGrouped = "true";
}

function setPosition(action, row, column) {
  // Check each current node, including fresh children in a previously processed container.
  if (action.style.gridRow !== String(row)) action.style.gridRow = String(row);
  if (action.style.gridColumn !== String(column)) action.style.gridColumn = String(column);
}
