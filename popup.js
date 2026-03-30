// Popup-only implementation (fixed): create group by grouping the current tab itself.
const CATS = [
  { key: "work",          title: "🧠 Work",          color: "blue"    },
  { key: "learning",      title: "📚 Learning",      color: "green"   },
  { key: "entertainment", title: "🎬 Entertainment", color: "purple"  },
  { key: "social",        title: "💬 Social",        color: "orange"  },
  { key: "shopping",      title: "🛒 Shopping",      color: "pink"    },
  { key: "dev",           title: "🧩 Dev",           color: "cyan"    },
  { key: "news",          title: "📰 News",          color: "red"     }
];

const els = {
  grid: document.getElementById("categoryGrid"),
  tidyBtn: document.getElementById("tidyBtn")
};

function colorDot(c){
  const map = { grey:"#94a3b8", blue:"#60a5fa", red:"#f87171", yellow:"#facc15",
                green:"#4ade80", pink:"#f472b6", purple:"#a78bfa", cyan:"#22d3ee", orange:"#fb923c" };
  return map[c] || "#94a3b8";
}

function render(){
  els.grid.innerHTML = "";
  for (const cat of CATS){
    const card = document.createElement("div");
    card.className = "cat";
    card.innerHTML = `
      <div class="cat-emoji">${cat.title.split(" ")[0]}</div>
      <div class="cat-name">${cat.title.split(" ").slice(1).join(" ")}</div>
      <div class="cat-color" style="background:${colorDot(cat.color)}"></div>
    `;
    card.addEventListener("click", () => assignCurrentTab(cat));
    els.grid.appendChild(card);
  }
}

async function findExistingGroupId(windowId, title){
  // Look for a group with this title in THIS window only
  const groups = await chrome.tabGroups.query({ windowId, title });
  return groups.length ? groups[0].id : null;
}

async function assignCurrentTab(cat){
  try {
    // Guard: feature support
    if (!chrome.tabGroups || !chrome.tabs?.group) {
      console.warn("Tab Groups not supported in this browser.");
      window.close();
      return;
    }

    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || tab.pinned) { window.close(); return; }

    // If a group already exists with this title, add the tab to it.
    let groupId = await findExistingGroupId(tab.windowId, cat.title);
    if (groupId != null) {
      await chrome.tabs.group({ tabIds: [tab.id], groupId });
    } else {
      // Create a new group by grouping THIS TAB (can't create empty groups)
      groupId = await chrome.tabs.group({ tabIds: [tab.id] });
      await chrome.tabGroups.update(groupId, { title: cat.title, color: cat.color });
    }

    // Optional: keep "Work" group toward the left
    if (cat.key === "work") {
      const tabsInGroup = await chrome.tabs.query({ groupId });
      if (tabsInGroup.length) {
        const first = tabsInGroup.reduce((min, t) => t.index < min.index ? t : min, tabsInGroup[0]);
        await chrome.tabs.move(tab.id, { index: first.index });
      }
    }
    window.close();
  } catch (e) {
    console.error("Assign failed:", e);
    window.close();
  }
}

// Bonus: “Tidy this window” groups by domain (neutral colors)
async function tidyWindow(){
  try {
    if (!chrome.tabGroups || !chrome.tabs?.group) return;
    const tabs = await chrome.tabs.query({ currentWindow: true });
    const byDomain = {};
    for (const t of tabs){
      if (!t.url || t.pinned) continue;
      let host = "";
      try { host = new URL(t.url).hostname; } catch {}
      if (!host) continue;
      (byDomain[host] ||= []).push(t.id);
    }

    const colors = ["grey","blue","red","yellow","green","pink","purple","cyan","orange"];
    let ci = 0;
    for (const [host, tabIds] of Object.entries(byDomain)){
      if (tabIds.length < 2) continue; // only group if 2+ tabs of same domain
      const groupId = await chrome.tabs.group({ tabIds });
      await chrome.tabGroups.update(groupId, { title: `🌐 ${host}`, color: colors[ci++ % colors.length] });
    }
  } catch (e) {
    console.error("Tidy failed:", e);
  }
}

render();
els.tidyBtn?.addEventListener("click", tidyWindow);
