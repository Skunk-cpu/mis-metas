const key=text=>String(text??"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
const match=(items,item)=>items.find(x=>x.id===item.id)??items.find(x=>key(x.name)===key(item.name));
export function importPlan(current, incoming) {
  const result=structuredClone(current);
  const stats={newGoals:0,existingGoals:0,newSteps:0,existingSteps:0,newWishes:0,ambiguous:0};
  const categories=new Map();
  for (const category of incoming.categories) {
    const found=match(result.categories,category);
    if (!found) result.categories.push(category);
    categories.set(category.id,found?.id??category.id);
  }
  for (const candidate of incoming.goals) {
    const direct=result.goals.find(g=>g.id===candidate.id);
    const named=result.goals.filter(g=>g.categoryId===categories.get(candidate.categoryId)&&key(g.name)===key(candidate.name));
    if (!direct&&named.length>1) { stats.ambiguous++;continue; }
    const found=direct??named[0];
    if (!found) {
      // Combining brings plans. Financial records belong to the chosen live ledger.
      const {savingsEntries,...plan}=candidate;
      result.goals.push({...plan,categoryId:categories.get(candidate.categoryId),saved:0});
      stats.newGoals++;stats.newSteps+=candidate.steps.length;
      continue;
    }
    stats.existingGoals++;
    const stepMap=new Map();
    const added=new Set();
    for (const step of candidate.steps) {
      const known=match(found.steps,step);
      if (known) {stepMap.set(step.id,known.id);stats.existingSteps++;}
      else {
        const copy={...step,dependencies:[]};
        found.steps.push(copy);
        stepMap.set(step.id,copy.id);
        added.add(copy.id);
        stats.newSteps++;
      }
    }
    for (const step of candidate.steps) {
      if (!added.has(step.id)) continue;
      const target=found.steps.find(x=>x.id===step.id);
      target.dependencies=[...new Set(step.dependencies.map(id=>stepMap.get(id)).filter(id=>id&&id!==target.id))];
      if (step.parentId) target.parentId=stepMap.get(step.parentId)??"";
    }
  }
  for (const wish of incoming.wishlist) {
    const copy={...wish,categoryId:categories.get(wish.categoryId)};
    if (!result.wishlist.some(x=>x.id===wish.id || (x.categoryId===copy.categoryId && key(x.name)===key(wish.name)))) {
      result.wishlist.push(copy);stats.newWishes++;
    }
  }
  return {result,stats};
}
