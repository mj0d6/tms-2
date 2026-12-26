/** The guide's own diagrams redrawn with Arabic labels; screenshots of the system stay as they are. */
interface Node { label: string; tone: 'bank' | 'merchant' | 'store' | 'department' | 'terminal' | 'group'; children?: Node[] }

const terminals = (from: number, to: number): Node[] => Array.from({ length: to - from + 1 }, (_, i) => ({ label: `نقطة البيع ${from + i}`, tone: 'terminal' }));
const store = (n: number, children: Node[]): Node => ({ label: `المتجر ${n}`, tone: 'store', children });
const department = (n: number, children: Node[]): Node => ({ label: `القسم ${n}`, tone: 'department', children });
const merchant = (n: number, children: Node[]): Node => ({ label: `التاجر ${n}`, tone: 'merchant', children });
const bank = (children: Node[]): Node => ({ label: 'البنك X', tone: 'bank', children });

const TREES: Record<string, Node> = {
  'model-1': bank([merchant(1, [store(1, terminals(1, 1))])]),
  'model-2': bank([merchant(1, [store(1, terminals(1, 5))])]),
  'model-3': bank([merchant(1, [store(1, terminals(1, 2)), store(2, terminals(3, 3))])]),
  'model-4': bank([merchant(1, [store(1, [department(1, terminals(1, 2)), department(2, terminals(3, 3))]), store(2, [department(3, terminals(4, 4)), department(4, terminals(5, 6))])])]),
  'model-5': bank([{ label: 'مجموعة التجار', tone: 'group', children: [merchant(1, [store(1, terminals(1, 2)), store(2, terminals(3, 3))]), merchant(2, [store(3, terminals(4, 4))]), merchant(3, [store(4, terminals(5, 6))])] }]),
};

const BOX = 176;
const BOX_HEIGHT = 50;
const GAP = 20;
const LEVEL = 92;

interface Placed { label: string; tone: Node['tone']; x: number; y: number; parent?: { x: number; y: number } }

/** Places leaves from right to left and centres every parent above its children. */
export function placeTree(root: Node): { nodes: Placed[]; width: number; height: number } {
  const nodes: Placed[] = [];
  let leaves = 0;
  let depthMax = 0;
  const count = (node: Node): number => node.children?.length ? node.children.reduce((sum, child) => sum + count(child), 0) : 1;
  const total = count(root);
  const width = total * BOX + (total - 1) * GAP;
  const place = (node: Node, depth: number): Placed => {
    depthMax = Math.max(depthMax, depth);
    const children = (node.children ?? []).map((child) => place(child, depth + 1));
    let x: number;
    const first = children[0];
    const last = children[children.length - 1];
    if (first && last) x = (first.x + last.x) / 2;
    else { x = width - BOX / 2 - leaves * (BOX + GAP); leaves += 1; }
    const placed: Placed = { label: node.label, tone: node.tone, x, y: depth * LEVEL };
    for (const child of children) child.parent = { x, y: placed.y + BOX_HEIGHT };
    nodes.push(placed);
    return placed;
  };
  place(root, 0);
  return { nodes, width, height: depthMax * LEVEL + BOX_HEIGHT };
}

function Tree({ name, title }: { name: string; title: string }) {
  const tree = TREES[name];
  if (!tree) return null;
  const { nodes, width, height } = placeTree(tree);
  return <svg className="arabic-diagram" role="img" aria-label={title} viewBox={`-4 -4 ${width + 8} ${height + 8}`} style={{ width: Math.min(1230, width + 8) }}>
    <Arrow />
    {nodes.map((node, i) => node.parent ? <path key={`p${i}`} d={`M${node.x} ${node.y} V${node.y - 20} H${node.parent.x} V${node.parent.y + 4}`} className="diagram-line" markerEnd="url(#diagram-arrow)" /> : null)}
    {nodes.map((node, i) => <g key={i} className={`diagram-box diagram-${node.tone}`}><rect x={node.x - BOX / 2} y={node.y} width={BOX} height={BOX_HEIGHT} rx={12} /><text x={node.x} y={node.y + 33}>{node.label}</text></g>)}
  </svg>;
}

function Arrow() {
  return <defs><marker id="diagram-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" className="diagram-tip" /></marker></defs>;
}

const QUESTIONS: [string[], string[]][] = [
  [['عدة نقاط', 'بيع؟'], ['النموذج 1:', 'متجر بنقطة بيع واحدة']],
  [['عدة مواقع', 'فعلية؟'], ['النموذج 2:', 'متجر بعدة نقاط بيع']],
  [['عدة أنشطة', 'في الموقع؟'], ['النموذج 3:', 'متجر متعدد الفروع']],
  [['عدة علامات', 'تجارية؟'], ['النموذج 4:', 'متجر متعدد الأقسام']],
];

function Flowchart({ title }: { title: string }) {
  const step = 210;
  return <svg className="arabic-diagram" role="img" aria-label={title} viewBox="0 0 860 1010" style={{ width: 780 }}>
    <Arrow />
    {QUESTIONS.map(([question, model], i) => {
      const y = 90 + i * step;
      return <g key={i}>
        <path className="diagram-diamond" d={`M700 ${y - 85}L835 ${y}L700 ${y + 85}L565 ${y}z`} />
        <text className="diagram-light" x={700} y={y - 4}>{question[0]}</text><text className="diagram-light" x={700} y={y + 26}>{question[1]}</text>
        <path className="diagram-line" d={`M565 ${y}H352`} markerEnd="url(#diagram-arrow)" /><rect className="diagram-gap" x={432} y={y - 18} width={52} height={36} /><text className="diagram-answer" x={458} y={y + 8}>لا</text>
        <path className="diagram-line" d={i < 3 ? `M700 ${y + 85}V${y + step - 88}` : `M700 ${y + 85}V945H352`} markerEnd="url(#diagram-arrow)" /><rect className="diagram-gap" x={672} y={y + 88} width={56} height={30} /><text className="diagram-answer" x={700} y={y + 112}>نعم</text>
        <rect className="diagram-model" x={20} y={y - 50} width={328} height={100} /><text className="diagram-light diagram-strong" x={184} y={y - 8}>{model[0]}</text><text className="diagram-light" x={184} y={y + 28}>{model[1]}</text>
      </g>;
    })}
    <rect className="diagram-model" x={20} y={895} width={328} height={100} /><text className="diagram-light diagram-strong" x={184} y={937}>النموذج 5:</text><text className="diagram-light" x={184} y={973}>مجموعة متعددة العلامات التجارية</text>
  </svg>;
}

function Parameters({ title }: { title: string }) {
  const box = (key: string, tone: string, x: number, y: number, w: number, h: number, lines: string[]) => <g key={key} className={`diagram-box diagram-${tone}`}><rect x={x} y={y} width={w} height={h} rx={12} />{lines.map((line, i) => <text key={i} x={x + w / 2} y={y + h / 2 + 8 + (i - (lines.length - 1) / 2) * 32}>{line}</text>)}</g>;
  return <svg className="arabic-diagram" role="img" aria-label={title} viewBox="0 0 1230 560" style={{ width: 1200 }}>
    <rect className="diagram-frame" x={910} y={4} width={310} height={390} rx={18} /><text className="diagram-title" x={1065} y={46}>مجموعة البطاقات</text>
    {[1, 3, 2].map((n, i) => box(`card${n}`, 'merchant', 930, 66 + i * 106, 270, 92, ['ملف نظام البطاقات', `المدعوم ${n}`]))}
    <rect className="diagram-frame" x={570} y={4} width={310} height={200} rx={18} /><text className="diagram-title" x={725} y={46}>مجموعة EMV</text>
    {[1, 2].map((n, i) => box(`emv${n}`, 'store', 590, 66 + i * 64, 270, 52, [`ملف بيانات EMV ${n}`]))}
    {box('external', 'bank', 570, 250, 310, 110, ['الاتصال الخارجي'])}
    {box('terminal', 'department', 910, 430, 310, 110, ['ملف إعدادات', 'نقطة البيع'])}
    <path className="diagram-frame" d="M540 225H370V175L270 280L370 385V335H540z" /><text className="diagram-title" x={420} y={290}>ربط الإعدادات</text>
    {['التاجر', 'المتجر', 'القسم', 'نقطة البيع'].map((label, i) => box(label, 'merchant', 10, 80 + i * 105, 230, 78, [label]))}
  </svg>;
}

export function ArabicDiagram({ name, title }: { name: string; title: string }) {
  if (name === 'choose-model') return <Flowchart title={title} />;
  if (name === 'parameters') return <Parameters title={title} />;
  return <Tree name={name} title={title} />;
}
