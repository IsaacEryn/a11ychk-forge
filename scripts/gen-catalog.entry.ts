// a11ychk core 카탈로그에서 Confluence 문서 검사에 쓰는 규칙만 뽑아 JSON으로 낸다.
// core를 복제해 고치지 않기 위한 생성 단계다(AGENTS.md). 실행: node scripts/gen-catalog.mjs
import { RULE_BY_ID, KWCAG_ITEMS } from "../../a11ychk/packages/core/src/catalog-entry";

const AXE_RULES = ["image-alt", "empty-heading", "heading-order", "link-name", "p-as-heading", "page-has-heading-one"];

const kwcagOf = (slug: string) => {
  const k = KWCAG_ITEMS.find((i) => i.slug === slug);
  return k ? { slug: k.slug, number: k.serial, ksNo: k.ksNo, name: k.name } : null;
};

export const catalog = {
  rules: Object.fromEntries(
    AXE_RULES.map((id) => {
      const r = RULE_BY_ID.get(id);
      if (!r) throw new Error(`core catalog has no rule ${id}`);
      return [id, { wcag: r.wcag, level: r.level, kwcag: r.kwcag.map(kwcagOf).filter(Boolean), title: r.title, guide: r.guide }];
    })
  ),
  // 문서 전용 규칙은 core에 axe 규칙이 없어 KWCAG 항목만 core에서 가져온다.
  kwcag: Object.fromEntries(["table-structure", "meaningful-link-text"].map((s) => [s, kwcagOf(s)])),
};
