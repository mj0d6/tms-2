"""Arabic wording for the sentences the guide repeats for every module, so each repetition reads the same."""
from __future__ import annotations
import re
from glossary import ENTITIES, GLOSSARY

E = '|'.join(sorted(ENTITIES, key=len, reverse=True))
KNOWN = {name.lower(): name for name in ENTITIES}


def name(raw: str) -> str:
    raw = raw.strip()
    if raw == 'Terminal Parameter':
        raw = 'Terminal Parameters'
    return KNOWN[raw.lower()]


def the(raw: str) -> str: return ENTITIES[name(raw)][0]
def a(raw: str) -> str: return ENTITIES[name(raw)][1]
def fem(raw: str) -> bool: return ENTITIES[name(raw)][2]
def many(raw: str) -> str: return ENTITIES[name(raw)][3]
def ui(raw: str) -> str: return '{' + name(raw) + '}'
def new(raw: str) -> str: return f"[[{name(raw)}]] ({a(raw)}) {'جديدة' if fem(raw) else 'جديد'}"
def of(raw: str) -> str:
    word = the(raw)
    return 'لل' + word[2:] if word.startswith('ال') else 'ل' + word
def with_(raw: str) -> str: return 'ب' + the(raw)


VERB = {'created': 'إنشاء', 'updated': 'تحديث', 'deleted': 'حذف', 'added': 'إضافة'}
DONE = {'added': ('أُضيف', 'أُضيفت'), 'updated': ('حُدّث', 'حُدّثت'), 'deleted': ('حُذف', 'حُذفت'), 'created': ('أُنشئ', 'أُنشئت')}
SCREEN = {'Add': 'إضافة', 'View': 'عرض', 'Edit': 'تعديل', 'Update': 'تحديث', 'Delete': 'حذف'}
MODE = {'N': '“N” (New/Add: جديد/إضافة)', 'M': '“M” (Modify/Edit: تعديل)', 'D': '“D” (Delete: حذف)'}
WAYS = {'three': 'ثلاث', 'two': 'طريقتين'}
FIELD = {'acquiring bank': 'البنك المستحوذ', 'name': 'اسم', 'address': 'عنوان', 'contact number': 'رقم التواصل', 'email': 'البريد الإلكتروني', 'country': 'دولة',
         'region': 'منطقة', 'city': 'مدينة', 'activation status': 'حالة التفعيل'}


def rows(verb: str, ent: str) -> str:
    return f"سجل {the(ent)}"


def field(word: str, ent: str) -> str:
    ar = FIELD[word]
    if word in ('name', 'address', 'country', 'region', 'city'):
        return f'<b>{ar}</b> {the(ent)}'
    return f"<b>{ar}</b> {'الخاصة' if word == 'activation status' else 'الخاص'} {with_(ent)}"


PATTERNS: list[tuple[str, object]] = [
    (rf'List & View ({E})', lambda m: f'عرض قائمة {ui(m[1])} وتفاصيلها'),
    (rf'(?:Add|Create) New ({E})', lambda m: f'إضافة {new(m[1])}'),
    (rf'Edit & Update ({E})', lambda m: f"تعديل {ui(m[1])} {'وتحديثها' if fem(m[1]) else 'وتحديثه'}"),
    (rf'Delete ({E})', lambda m: f'حذف {ui(m[1])}'),
    (rf'Part (\d): Maker User – Create New ({E})', lambda m: f'الجزء {m[1]}: {{Maker User}} – إنشاء {new(m[2])}'),
    (rf'Part (\d): Maker User – Edit & Update ({E})', lambda m: f"الجزء {m[1]}: {{Maker User}} – تعديل {ui(m[2])} {'وتحديثها' if fem(m[2]) else 'وتحديثه'}"),
    (rf'Part (\d): Maker User – Delete ({E})', lambda m: f'الجزء {m[1]}: {{Maker User}} – حذف {ui(m[2])}'),
    (r'Part (\d): Checker User – Review & Approve/Reject', lambda m: f'الجزء {m[1]}: {{Checker User}} – المراجعة ثم {{Approve/Reject}}'),
    (rf'({E}) List', lambda m: f'قائمة {ui(m[1])}'),
    (rf'({E}) Pending List', lambda m: f'القائمة المعلّقة لسجلات {ui(m[1])}'),
    (rf'(Add|View|Edit|Update|Delete) ({E}) Screen', lambda m: f'شاشة {SCREEN[m[1]]} {ui(m[2])}'),
    (rf'Confirm ({E}) Deletion( Screen)?', lambda m: f"{'شاشة ' if m[2] else ''}تأكيد حذف {ui(m[1])}"),
    (rf'({E}) Approval/Rejection Screen', lambda m: f'شاشة اعتماد {ui(m[1])} أو {"رفضها" if fem(m[1]) else "رفضه"}'),
    (rf'({E}) Single Approval/Rejection Screen', lambda m: f'شاشة الاعتماد/الرفض الفردي لسجل {ui(m[1])}'),
    (rf'({E}) Mass Approval/Rejection Screen (\d)', lambda m: f'شاشة الاعتماد/الرفض الجماعي لسجلات {ui(m[1])} – {m[2]}'),
    (rf'({E}) Upload Screen (\d)', lambda m: f'شاشة رفع سجلات {ui(m[1])} – {m[2]}'),
    (rf'({E}) Parameter Mapping Screen (\d)', lambda m: f'شاشة ربط إعدادات {ui(m[1])} – {m[2]}'),
    (r'Dashboard Screen (\d)', lambda m: f'شاشة {{Dashboard}} – {m[1]}'),
    (rf'(?i:Once the ({E}|Terminal Parameter)(?: record)? has been (created|updated|deleted)(?: following the above steps)?,(?: the)? records move) to the “Pending” list and must be reviewed by a Checker\.',
     lambda m: f"بعد {VERB[m[2].lower()]} {the(m[1])}{' باتباع الخطوات السابقة' if 'above steps' in m[0] else ''}، تنتقل السجلات إلى قائمة “{{Pending}}”، ويجب أن يراجعها {{Checker}}."),
    (r'Once (updated|deleted), the records move to the “Pending” list and must be reviewed by a Checker\.', lambda m: f'بعد {VERB[m[1]]} السجلات، تنتقل إلى قائمة “{{Pending}}”، ويجب أن يراجعها {{Checker}}.'),
    (rf'A\. If Approved by Checker User --> ({E}) record has been (added|updated|deleted) successfully\.', lambda m: f'<b>أ. إذا اعتمد {{Checker User}} الطلب</b> ← {"يُضاف" if m[2] == "added" else "يُحدَّث" if m[2] == "updated" else "يُحذف"} {rows(m[2], m[1])} بنجاح.'),
    (rf'A\. If Approved by Checker User --> ({E}) (?:record|and) the cascading records \(if any\) have been deleted successfully\.', lambda m: f'<b>أ. إذا اعتمد {{Checker User}} الطلب</b> ← يُحذف {rows("deleted", m[1])} والسجلات التابعة له <i>(إن وُجدت)</i> بنجاح.'),
    (rf'A\. If Approved by Checker User --> ({E}) and the cascading records \(if any\) have been deleted successfully\.', lambda m: f'<b>أ. إذا اعتمد {{Checker User}} الطلب</b> ← يُحذف {rows("deleted", m[1])} والسجلات التابعة له <i>(إن وُجدت)</i> بنجاح.'),
    (rf'A\. If Approved by Checker User --> ({E}) record updates has been applied successfully\.', lambda m: f'<b>أ. إذا اعتمد {{Checker User}} الطلب</b> ← تُطبَّق التحديثات على {rows("updated", m[1])} بنجاح.'),
    (rf'B\. If Rejected by Checker User --> Rejected ({E})(?: Profile)? record in the Pending list with rejected status and rejection reason in the remark field\.',
     lambda m: f'<b>ب. إذا رفض {{Checker User}} الطلب</b> ← يبقى {rows("", m[1])} المرفوض في {{Pending List}} بحالة مرفوض، مع سبب الرفض في حقل {{Remark}}.'),
    (rf'({E}) (created|updated|deleted) successfully\.', lambda m: f'{DONE[m[2]][1 if fem(m[1]) else 0]} {the(m[1])} بنجاح.'),
    (rf'(?:Click|Select) the specific ({E}) checkbox\.', lambda m: f'حدد مربع الاختيار بجانب سجل {the(m[1])} المطلوب.'),
    (rf'Select the specific ({E})(?: checkbox)? and click “?View”?\.', lambda m: f'حدد مربع الاختيار بجانب سجل {the(m[1])} المطلوب، ثم اضغط {{View}}.'),
    (rf'(?i:({E})) records can be (created|edited and updated|deleted) using one of (three|two) methods:', lambda m: f"يمكن {dict(created='إنشاء', deleted='حذف').get(m[2], 'تعديل')} سجلات {many(m[1])}{'' if m[2] != 'edited and updated' else ' وتحديثها'} بإحدى {'ثلاث طرق' if m[3] == 'three' else 'طريقتين'}:"),
    (rf'Fill the template with the (?i:({E})) data with mode column value to be “([NMD])” \([^)]*\)\.', lambda m: f'عبّئ النموذج ببيانات {many(m[1])}، واجعل قيمة عمود mode هي {MODE[m[2]]}.'),
    (rf'(?i:({E})) (?:Status): If the \w+ “Activation Status” has been set to “Inactive”, then all of the cascaded records \(([^)]*)\) will be Inactive\.',
     lambda m: f"<b>حالة {the(m[1])}:</b> إذا ضُبطت قيمة {{Activation Status}} {of(m[1])} على “{{Inactive}}”، تصبح كل السجلات التابعة ({kids(m[2])}) غير نشطة."),
    (rf'({E}) Deletion: If the \w+ has been deleted, then all of the cascaded records \(([^)]*)\) will be deleted\.', lambda m: f"<b>حذف {the(m[1])}:</b> إذا حُذف {the(m[1])}، تُحذف كل السجلات التابعة له ({kids(m[2])})."),
    (rf'(?i:If the ({E}) is mapped to a merchant, store, department, or terminal), then, a de-linkage must happen before the deletion\.', lambda m: f"إذا كانت {the(m[1])} مرتبطة بتاجر أو متجر أو قسم أو نقطة بيع، فيجب فك الارتباط قبل الحذف."),
    (r'“([^”]+)” Menu -> “([^”]+)” Tab', lambda m: f'قائمة “{{{m[1]}}}” ← تبويب “{{{m[2]}}}”'),
    (r'“([^”]+)” Menu', lambda m: f'قائمة “{{{m[1]}}}”'),
    (r'(?:Acquirer|Aggregator|MSP)(?: Maker| Checker)?(?:, (?:Acquirer|Aggregator|MSP)(?: Maker| Checker)?)*', lambda m: '، '.join('MSP' if part == 'MSP' else '{' + part + '}' for part in m[0].split(', '))),
    # field reference
    (rf'The <b>(acquiring bank|name|address|contact number|email|country|region|city|activation status)</b> (?:of|for|representing) the (?i:({E}))\.', lambda m: field(m[1], m[2]) + '.'),
    (rf'The <b>(country|region|city|address)</b> of the (?i:({E})), (?:and it|the value) will be auto populated based on the store selection\.', lambda m: f'<b>{FIELD[m[1]]}</b> {the(m[2])}، {"ويُعبَّأ" if m[1] == "address" else "وتُعبَّأ"} تلقائيًا بناءً على المتجر المختار.'),
    (rf'The <b>ID of the (store|department|terminal) merchant\.?</b>\.? The list of merchant IDs displayed will be based on the bank selection\.', lambda m: f'<b>رقم التاجر الذي {"تتبعه" if fem(m[1]) else "يتبعه"} {the(m[1])}</b>. تظهر قائمة أرقام التجار بناءً على البنك المختار.'),
    (rf'The <b>name of the (store|department|terminal) merchant</b>\. The list of merchant names displayed will be based on the bank selection\.', lambda m: f'<b>اسم التاجر الذي {"تتبعه" if fem(m[1]) else "يتبعه"} {the(m[1])}</b>. تظهر قائمة أسماء التجار بناءً على البنك المختار.'),
    (rf'<i>\*The user can either select the Merchant ID or Name to link the (store|department) to the merchant\.</i>', lambda m: f'<i>* يمكن للمستخدم اختيار {{Merchant ID}} أو اسم التاجر لربط {the(m[1])} بالتاجر.</i>'),
    (r'<i>\*This field will be present and mandatory in case (?:the )?(.+?) field (?:selection|value) was “?([^”.]+?)”?\.”?</i>', lambda m: f'<i>* يظهر هذا الحقل ويكون إلزاميًا إذا كانت قيمة حقل {{{m[1]}}} هي “{{{m[2]}}}”.</i>'),
    (rf'- <b>Active</b>: Active (\w+)\.?', lambda m: f'- <b>{{Active}}</b>: {the(m[1])} {"نشطة" if fem(m[1]) else "نشط"}.'),
    (rf'- <b>Inactive</b>: Inactive (\w+) and all of the cascaded records\.', lambda m: f'- <b>{{Inactive}}</b>: {the(m[1])} وكل السجلات التابعة له غير نشطة.'),
    (rf'This field is to capture the <b>activation status</b> of the (\w+)\.', lambda m: f'يحدد هذا الحقل <b>حالة التفعيل</b> الخاصة {with_(m[1])}.'),
    (rf'The split payment value of the (\w+) is to indicate the <b>enablement of split payment</b>, where “Yes” will enable split payments on the terminal, and “No” will disable it\.', lambda m: f'تحدد قيمة تقسيم الدفع الخاصة {with_(m[1])} <b>تفعيل تقسيم الدفع</b>؛ فاختيار “{{Yes}}” يفعّله على نقطة البيع، واختيار “{{No}}” يعطّله.'),
    (rf'The <b>(minimum|maximum) amount</b> allowed if the amount to be split using the split payment\.', lambda m: f'<b>{"الحد الأدنى" if m[1] == "minimum" else "الحد الأعلى"} للمبلغ</b> المسموح به عند تقسيم المبلغ باستخدام تقسيم الدفع.'),
    (rf'The <b>(minimum|maximum) number of card holder</b> allowed if the amount to be split using the split payment\.', lambda m: f'<b>{"الحد الأدنى" if m[1] == "minimum" else "الحد الأعلى"} لعدد حاملي البطاقات</b> المسموح به عند تقسيم المبلغ باستخدام تقسيم الدفع.'),
    (r'<b>HHMM:?</b>:? First 2-digit hours and should not exceed 23hrs, second 2-digit minutes and should not exceed 59mins\.', lambda m: '<b>HHMM</b>: أول 2 خانات للساعات ولا تتجاوز 23 ساعة، وثاني 2 خانات للدقائق ولا تتجاوز 59 دقيقة.'),
    (r'Alphanumeric(?: characters)? with length (?:less than or equal to )?([\d -]+)', lambda m: f"أحرف وأرقام، {'الطول أقل من أو يساوي' if 'less' in m[0] else 'الطول'} {m[1]}"),
    (r'Numeric with length ([\d-]+)', lambda m: f'أرقام، الطول {m[1]}'),
    (r'Numeric without all zeros with length ([\d-]+)', lambda m: f'أرقام ليست كلها أصفارًا، الطول {m[1]}'),
    (r'Numeric characters with length less than or equal to (\d+)', lambda m: f'أرقام، الطول أقل من أو يساوي {m[1]}'),
    (r'Arabic characters with length less than or equal (\d+)', lambda m: f'أحرف عربية، الطول أقل من أو يساوي {m[1]}'),
    # button presses last, they are the widest patterns
    (r'Click “?([^”.]+?)”?\.?', lambda m: f'اضغط {{{m[1]}}}.' if m[1] in GLOSSARY else None),
]


def kids(raw: str) -> str:
    return ' و'.join(['المتجر', 'القسم', 'نقطة البيع'][-(raw.count(',') + 1 if ',' in raw else 2 if ' and ' in raw else 1):])


def by_pattern(text: str) -> str | None:
    for pattern, make in PATTERNS:
        match = re.fullmatch(pattern, text)
        if match:
            result = make(match)
            if result:
                return result
    return None
