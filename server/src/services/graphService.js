function detectCycleWithNames(topics, overrideTopicId = null, overridePrereqIds = null) {
  const map = new Map();
  for (const t of topics) {
    const id = t._id.toString();
    const prereqs =
      overrideTopicId && id === overrideTopicId.toString()
        ? overridePrereqIds.map((p) => p.toString())
        : (t.prerequisites || []).map((p) => p.toString());

    map.set(id, {
      id,
      title: t.title,
      prereqs,
    });
  }

  // Self-dependency check
  if (overrideTopicId && overridePrereqIds) {
    const targetId = overrideTopicId.toString();
    if (overridePrereqIds.some((p) => p.toString() === targetId)) {
      const node = map.get(targetId);
      return [node?.title || targetId, node?.title || targetId];
    }
  }

  // Edge direction: prereq -> topic (prereq must come before topic)
  // Using 3-color DFS on topic -> prereqs finds exact cycle path immediately
  const state = new Map(); // 0 = unvisited, 1 = visiting, 2 = visited
  const stack = [];

  function dfs(nodeId) {
    state.set(nodeId, 1);
    stack.push(nodeId);

    const node = map.get(nodeId);
    if (node) {
      for (const prereqId of node.prereqs) {
        if (!map.has(prereqId)) continue;
        const st = state.get(prereqId) || 0;
        if (st === 1) {
          const cycleStartIdx = stack.indexOf(prereqId);
          const cycleIds = [...stack.slice(cycleStartIdx), prereqId];
          return cycleIds.map((cid) => map.get(cid)?.title || cid);
        }
        if (st === 0) {
          const found = dfs(prereqId);
          if (found) return found;
        }
      }
    }

    stack.pop();
    state.set(nodeId, 2);
    return null;
  }

  for (const id of map.keys()) {
    if ((state.get(id) || 0) === 0) {
      const cycle = dfs(id);
      if (cycle) return cycle;
    }
  }

  return null;
}

function buildSuggestedPrerequisites(topics) {
  const byUnit = new Map();
  for (const t of topics) {
    const unitKey = t.unit ? t.unit.toString() : 'none';
    if (!byUnit.has(unitKey)) byUnit.set(unitKey, []);
    byUnit.get(unitKey).push(t);
  }

  const suggestions = [];
  for (const unitTopics of byUnit.values()) {
    const sorted = [...unitTopics].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
    for (let i = 1; i < sorted.length; i += 1) {
      const prev = sorted[i - 1];
      const curr = sorted[i];
      const existing = new Set((curr.prerequisites || []).map((p) => p.toString()));
      if (!existing.has(prev._id.toString())) {
        suggestions.push({
          topicId: curr._id.toString(),
          topicTitle: curr.title,
          suggestedPrereqId: prev._id.toString(),
          suggestedPrereqTitle: prev.title,
        });
      }
    }
  }
  return suggestions;
}

module.exports = {
  detectCycleWithNames,
  buildSuggestedPrerequisites,
};
