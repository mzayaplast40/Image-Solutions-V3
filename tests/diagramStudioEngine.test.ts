import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  detectTextDirection,
  normalizeArabicDigits,
  wrapTextByWordBoundaries,
} from '../src/tools/diagram-studio/arabicRtlText.ts';
import {
  parseInputToDiagram,
  serializeDiagramToMermaid,
  tryImportDiagramFromSvg,
} from '../src/tools/diagram-studio/parserAndSerializer.ts';
import {
  analyzeDiagramHealth,
  computeGanttCriticalPathAndPositions,
  formatCalendarDate,
  isWeekendDay,
  layoutOrgChartTree,
} from '../src/tools/diagram-studio/layoutEngine.ts';
import { buildDiagramSvg } from '../src/tools/diagram-studio/exporters.ts';
import {
  DIAGRAM_STUDIO_FAQS_BY_LANG,
  DIAGRAM_STUDIO_SEO_BY_LANG,
} from '../src/i18n/diagramStudioStrings.ts';
import { SUPPORTED_LANG_CODES } from '../src/i18n/languages.ts';
import { TOOLS } from '../src/registry/tools.ts';
import { SEO_TOOLS_CONFIG } from '../src/config/seo-tools-config.ts';

describe('Diagram Studio Engine (Tool #152)', () => {
  it('parses and round-trips Mermaid flowchart with Arabic RTL labels without corrupting syntax', () => {
    const code = `flowchart RL
    A(["استلام الطلب #١٠٢٤"]) --> B{"اكتمال البيانات؟"}
    B -->|"نعم"| C["الحالة: pending — مراجعة المدير"]
    B -->|"لا"| D["طلب #1024 — approved"]`;

    const parsed = parseInputToDiagram(code, 'emerald-gulf');
    assert.equal(parsed.diagnostics.length, 0);
    assert.equal(parsed.document.type, 'flowchart');
    assert.equal(parsed.document.direction, 'RL');
    assert.equal(parsed.document.rtl, true);
    assert.equal(parsed.document.nodes.length, 4);
    assert.equal(parsed.document.edges.length, 3);

    const nodeC = parsed.document.nodes.find((n) => n.id === 'C');
    assert.ok(nodeC);
    assert.equal(nodeC.label, 'الحالة: pending — مراجعة المدير');

    const serialized = serializeDiagramToMermaid(parsed.document);
    assert.ok(serialized.code.startsWith('flowchart RL'));
    const reparsed = parseInputToDiagram(serialized.code, 'emerald-gulf');
    assert.equal(reparsed.document.nodes.length, 4);
    assert.equal(reparsed.document.edges.length, 3);
    assert.equal(reparsed.document.nodes.find((n) => n.id === 'D')?.label, 'طلب #1024 — approved');
  });

  it('wraps mixed-direction Arabic + English labels at word boundaries only', () => {
    const mixed1 = 'الحالة: pending';
    const mixed2 = 'طلب #1024 — approved';
    assert.equal(detectTextDirection(mixed1), 'rtl');
    assert.equal(detectTextDirection(mixed2), 'rtl');
    assert.equal(normalizeArabicDigits('١٠٢٤'), '1024');

    const lines1 = wrapTextByWordBoundaries(mixed1, 90, 14, 'Cairo');
    assert.ok(lines1.length >= 1);
    assert.equal(lines1.join(' '), mixed1);

    const lines2 = wrapTextByWordBoundaries(mixed2, 110, 14, 'Cairo');
    assert.ok(lines2.length >= 1);
    // Ensure whole words stay intact (no sliced 'approv' + 'ed')
    assert.ok(lines2.some((l) => l.includes('approved')));
  });

  it('parses a 200-row Org Chart CSV, rolls up headcounts cleanly, and detects cycles/duplicates', () => {
    const rows = ['name,title,manager,department'];
    rows.push('Employee 1,CEO,,Executive');
    for (let i = 2; i <= 200; i++) {
      const mgrNum = Math.floor((i - 2) / 3) + 1;
      rows.push(`Employee ${i},Specialist ${i},Employee ${mgrNum},Engineering`);
    }
    const csv = rows.join('\n');
    const parsed = parseInputToDiagram(csv, 'royal-navy');
    assert.equal(parsed.document.type, 'orgchart');
    assert.equal(parsed.document.nodes.length, 200);

    const laidOut = layoutOrgChartTree(parsed.document, { orgLayoutStyle: 'vertical' });
    const ceo = laidOut.nodes.find((n) => n.label === 'Employee 1');
    assert.ok(ceo);
    assert.equal(ceo.headcountRollup, 199);

    // Check cycle & duplicate employee detection
    const cyclicCsv = `name,title,manager
Alice,Lead,Bob
Bob,Manager,Alice
Alice,Duplicate,Bob`;
    const cyclicParsed = parseInputToDiagram(cyclicCsv, 'royal-navy');
    const issues = analyzeDiagramHealth(cyclicParsed.document);
    assert.ok(issues.some((i) => i.kind === 'org-cycle'), 'Expected org-cycle issue');
    assert.ok(issues.some((i) => i.kind === 'duplicate-employee'), 'Expected duplicate-employee issue');
  });

  it('computes Gantt dependencies, Critical Path, Friday-Saturday weekends, and Hijri dates', () => {
    const ganttCode = `gantt
    title Arabic Launch Plan
    dateFormat YYYY-MM-DD
    section Core
    Task One :done, t1, 2027-01-01, 5d
    Task Two :active, t2, after t1, 4d
    Parallel Short :t3, 2027-01-01, 2d`;

    const parsed = parseInputToDiagram(ganttCode, 'emerald-gulf');
    assert.equal(parsed.document.type, 'gantt');
    const withCpm = computeGanttCriticalPathAndPositions(parsed.document);

    const t1 = withCpm.nodes.find((n) => n.id === 't1');
    const t2 = withCpm.nodes.find((n) => n.id === 't2');
    const t3 = withCpm.nodes.find((n) => n.id === 't3');
    assert.ok(t1?.gantt?.isCritical);
    assert.ok(t2?.gantt?.isCritical);
    assert.equal(t3?.gantt?.isCritical, false);

    // 2027-01-01 is Friday
    const fridayIso = '2027-01-01';
    assert.equal(isWeekendDay(fridayIso, 'fri-sat'), true);
    assert.equal(isWeekendDay(fridayIso, 'sat-sun'), false);

    const hijriLabel = formatCalendarDate(fridayIso, 'hijri', 'ar');
    assert.ok(hijriLabel.length > 0);
  });

  it('exports pure native SVG (no foreignObject) with embedded metadata round-trip', () => {
    const parsed = parseInputToDiagram('flowchart TD\n    Start(["ابدأ"]) --> End(["انته"])', 'midnight-violet');
    const svg = buildDiagramSvg(parsed.document, { includeMetadata: true });
    assert.ok(!svg.includes('<foreignObject'), 'Exported SVG must not contain foreignObject');
    assert.ok(svg.includes('data-diagram-studio='), 'Exported SVG must embed round-trip metadata');
    assert.ok(svg.includes('unicode-bidi="plaintext"'));

    const restored = tryImportDiagramFromSvg(svg);
    assert.ok(restored);
    assert.equal(restored.nodes.length, 2);
    assert.equal(restored.nodes[0].label, 'ابدأ');
  });

  it('verifies Tool #152 registration, 16-language SEO metadata, and 6-item FAQs', () => {
    const registered = TOOLS.find((t) => t.id === 'diagram-studio');
    assert.ok(registered);
    assert.equal(registered.workbenchMode, 'diagram-studio');
    assert.ok(SEO_TOOLS_CONFIG['diagram-studio']);
    assert.equal(SEO_TOOLS_CONFIG['diagram-studio'].ar.faqs.length, 6);
    assert.equal(SEO_TOOLS_CONFIG['diagram-studio'].en.faqs.length, 6);

    for (const lang of SUPPORTED_LANG_CODES) {
      assert.ok(DIAGRAM_STUDIO_SEO_BY_LANG[lang].title.length > 10, `Missing SEO title for ${lang}`);
      assert.ok(DIAGRAM_STUDIO_SEO_BY_LANG[lang].description.length >= 60, `Short meta desc for ${lang}`);
      assert.equal(DIAGRAM_STUDIO_FAQS_BY_LANG[lang].length, 6, `Expected 6 FAQs for ${lang}`);
    }
  });
});
