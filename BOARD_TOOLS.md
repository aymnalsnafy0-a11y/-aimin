# أدوات فصل المعلم

التعريف التنفيذي لكل أداة في board-engine.js ويُرسل إلى مزود الصوت ضمن تعريف الدوال. الأسماء والحقول، وجميع الحقول إلزامية:

| الأداة | الحقول |
|---|---|
| write_text, write_chinese, write_pinyin, write_translation, display_question, reveal_answer, replace_element | id, text |
| draw_arrow, draw_line, move_element | from, to |
| draw_shape, erase_element, focus_element, animate_text | id |
| highlight_word, underline_word | id, word |
| create_table | id, cells, columns |
| create_timeline | id, cells |
| show_correction | id, original, corrected, reason |
| clear_board, wait_for_student | بلا حقول |

النصوص محدودة الطول والجدول يقبل 2 إلى 5 أعمدة وصفوفًا مكتملة. الاستدعاءات المرفوضة لا تصل إلى المتصفح. الأحداث المعروضة ترتبط ببداية حزمة الصوت التالية، والانتظار يرتبط بنهاية الرد. يقيس المتصفح مواعيد التنفيذ بساعة AudioContext. يتوقف التقدم عند إيقاف AudioContext مؤقتًا، ويُلغي طلب المقاطعة الأحداث المعلقة. الحد الزمني هو حزمة صوتية وفق ترتيب إرسال المزود.

أدوات الذاكرة هي record_correction وrate_review. الأولى تحتاج أصلاً مطابقًا لشاهد من الطالب وتكتب تصحيحًا وبطاقة في معاملة واحدة. الثانية تحتاج رقم بطاقة مستحقة من سياق المراجع ومحاولة فعلية. تخزن قاعدة البيانات نتيجة المراجعة وموعدها لكل لغة.
