#!/usr/bin/env python3
"""Insert Taiwan election blackout i18n keys into src/lib/i18n.ts (Li, 2026-12-09).

Adds 5 keys after every `legalS8P2:` line (36 occurrences = STRINGS + 35
language overrides): blackoutNote, blackoutBanner, legalS9Title, legalS9P1,
legalS9P2. The language of each legalS8P2 line is determined by the nearest
preceding override-block header (e.g. `  es: {`, `  "zh-CN": {`); the block
before any override header is STRINGS (English).

Values contain no literal double quotes or backslashes, so they are emitted
inside double quotes as-is. The script verifies it touched exactly 36 lines
and that every language got all 5 keys; it aborts without writing on any
mismatch.
"""
import re
import sys

PATH = "/home/hatch/workspace/opinion-wall-deploy/src/lib/i18n.ts"

# Language order of the override blocks in the file (STRINGS/en first).
LANGS = ["en", "zh-CN", "zh-TW", "es", "fr", "ar", "ru", "uk", "fa", "pt",
         "it", "de", "he", "ja", "ko", "hi", "ta", "vi", "th", "id", "tr",
         "fil", "pl", "nl", "el", "ro", "cs", "hu", "sv", "no", "da", "fi",
         "bn", "ur", "ms", "mn"]

T = {
"en": {
  "blackoutNote": "Ratings paused during the election blackout period.",
  "blackoutBanner": "Aggregated ratings for this politician are hidden during the Taiwan election blackout period — the 10 days before voting, through the end of voting — under Article 53 of the Election and Recall Act. Individual posts below remain visible.",
  "legalS9Title": "Taiwan election blackout (Republic of China)",
  "legalS9P1": "The ratings on this site are user ratings — a leaderboard of public opinion. They are not a poll, and are never presented as one. Under Article 53 of the Republic of China Election and Recall Act, no one may publish, report, disseminate, comment on or quote poll data in the 10 days before voting, through the end of voting. The Central Election Commission treats aggregated public opinions as poll data, so during that blackout period this site automatically hides aggregated ratings — positive share, scores, grades and rankings — for politicians of the Republic of China (Taiwan). Individual user posts remain visible: they are personal opinions, not aggregated poll data.",
  "legalS9P2": "Violating Article 53 carries a fine of NT$500,000 to NT$5,000,000 (Article 110). Blackout dates are set in the site's configuration and updated when the Central Election Commission announces an election date. The next scheduled election is the Republic of China presidential and legislative election in January 2028 (exact voting date to be announced by the Commission).",
},
"zh-CN": {
  "blackoutNote": "选举封关期间，评分暂停显示。",
  "blackoutBanner": "依据《公职人员选举罢免法》第 53 条，投票日前十日至投票时间截止前为民调封关期，本站自动隐藏这位政治人物的汇总评分（正面占比、分数、等级与排名）。下方的个别网友留言仍可正常浏览。",
  "legalS9Title": "台湾选举封关期（中华民国）",
  "legalS9P1": "本站的评分是网友评分——一份民意排行榜，不是民调，也绝不以民调自居。依据中华民国《公职人员选举罢免法》第 53 条，任何人于投票日前十日起至投票时间截止前，不得以任何方式发布、报道、散布、评论或引述有关候选人或选举的民意调查资料。中央选举委员会认定，将民众对候选人或选举的意见表达汇总公开，即属民意调查资料；因此封关期间，本站会自动隐藏中华民国（台湾）政治人物的汇总评分——正面占比、分数、等级与排名。个别网友留言仍可正常浏览，那是个人意见，不是汇总后的民调资料。",
  "legalS9P2": "违反第 53 条者，依据第 110 条处新台币 50 万元以上 500 万元以下罚锾。封关日期由本站设定，并于中央选举委员会公布选举日期后更新。下一次预定选举为 2028 年 1 月中华民国总统副总统及立法委员选举（确切投票日待中选会公布）。",
},
"zh-TW": {
  "blackoutNote": "選舉封關期間，評分暫停顯示。",
  "blackoutBanner": "依《公職人員選舉罷免法》第 53 條，投票日前十日至投票時間截止前為民調封關期，本站自動隱藏這位政治人物的彙整評分（正面占比、分數、等級與排名）。下方的個別網友留言仍可正常瀏覽。",
  "legalS9Title": "臺灣選舉封關期（中華民國）",
  "legalS9P1": "本站的評分是網友評分——一份民意排行榜，不是民調，也絕不以民調自居。依中華民國《公職人員選舉罷免法》第 53 條，任何人於投票日前十日起至投票時間截止前，不得以任何方式發布、報導、散布、評論或引述有關候選人或選舉的民意調查資料。中央選舉委員會認定，將民眾對候選人或選舉的意見表達彙計公開，即屬民意調查資料；因此封關期間，本站會自動隱藏中華民國（臺灣）政治人物的彙整評分——正面占比、分數、等級與排名。個別網友留言仍可正常瀏覽，那是個人意見，不是彙計後的民調資料。",
  "legalS9P2": "違反第 53 條者，依第 110 條處新臺幣 50 萬元以上 500 萬元以下罰鍰。封關日期由本站設定，並於中央選舉委員會公布選舉日期後更新。下一次預定選舉為 2028 年 1 月中華民國總統副總統及立法委員選舉（確切投票日待中選會公布）。",
},
"es": {
  "blackoutNote": "Calificaciones en pausa durante el período de veda electoral.",
  "blackoutBanner": "Según el artículo 53 de la Ley de Elección y Revocación, está prohibido publicar datos de encuestas en los 10 días previos a la votación, hasta el cierre de la votación. Durante ese período, este sitio oculta automáticamente las calificaciones agregadas de este político (porcentaje positivo, puntajes, grados y rankings). Las publicaciones individuales siguen visibles.",
  "legalS9Title": "Veda electoral de Taiwán (República de China)",
  "legalS9P1": "Las calificaciones de este sitio son calificaciones de usuarios: una tabla de opinión pública. No son una encuesta y nunca se presentan como tal. Según el artículo 53 de la Ley de Elección y Revocación de la República de China, nadie puede publicar, informar, difundir, comentar ni citar datos de encuestas en los 10 días previos a la votación, hasta el cierre de la votación. La Comisión Electoral Central considera que las opiniones públicas agregadas son datos de encuestas, por lo que durante la veda este sitio oculta automáticamente las calificaciones agregadas —porcentaje positivo, puntajes, grados y rankings— de los políticos de la República de China (Taiwán). Las publicaciones individuales de usuarios siguen visibles: son opiniones personales, no datos de encuestas agregados.",
  "legalS9P2": "Violar el artículo 53 conlleva una multa de NT$500,000 a NT$5,000,000 (artículo 110). Las fechas de veda se configuran en el sitio y se actualizan cuando la Comisión Electoral Central anuncia una fecha de elección. La próxima elección programada es la elección presidencial y legislativa de la República de China en enero de 2028 (fecha exacta de votación pendiente de anuncio por la Comisión).",
},
"fr": {
  "blackoutNote": "Notes suspendues pendant la période de black-out électoral.",
  "blackoutBanner": "En vertu de l'article 53 de la loi sur l'élection et la révocation, il est interdit de publier des données de sondage dans les 10 jours précédant le vote, jusqu'à la clôture du scrutin. Pendant cette période, ce site masque automatiquement les notes agrégées de cet homme politique (part positive, scores, grades et classements). Les publications individuelles restent visibles.",
  "legalS9Title": "Black-out électoral à Taïwan (République de Chine)",
  "legalS9P1": "Les notes de ce site sont des notes d'utilisateurs — un classement de l'opinion publique. Ce ne sont pas des sondages, et elles ne sont jamais présentées comme tels. En vertu de l'article 53 de la loi sur l'élection et la révocation de la République de Chine, personne ne peut publier, rapporter, diffuser, commenter ou citer des données de sondage dans les 10 jours précédant le vote, jusqu'à la clôture du scrutin. La Commission électorale centrale considère les opinions publiques agrégées comme des données de sondage ; pendant le black-out, ce site masque donc automatiquement les notes agrégées — part positive, scores, grades et classements — des hommes politiques de la République de Chine (Taïwan). Les publications individuelles des utilisateurs restent visibles : ce sont des opinions personnelles, pas des données de sondage agrégées.",
  "legalS9P2": "La violation de l'article 53 est passible d'une amende de 500 000 à 5 000 000 NT$ (article 110). Les dates de black-out sont définies dans la configuration du site et mises à jour lorsque la Commission électorale centrale annonce une date d'élection. La prochaine élection prévue est l'élection présidentielle et législative de la République de Chine en janvier 2028 (date exacte du vote à annoncer par la Commission).",
},
"ar": {
  "blackoutNote": "التقييمات متوقفة مؤقتًا خلال فترة الصمت الانتخابي.",
  "blackoutBanner": "بموجب المادة 53 من قانون الانتخاب والإقالة، يُحظر نشر بيانات استطلاعات الرأي خلال الأيام العشرة التي تسبق التصويت وحتى انتهائه. خلال هذه الفترة، يخفي هذا الموقع تلقائيًا التقييمات المجمّعة لهذا السياسي (النسبة الإيجابية، النقاط، الدرجات، والترتيب). تبقى المنشورات الفردية ظاهرة.",
  "legalS9Title": "الصمت الانتخابي في تايوان (جمهورية الصين)",
  "legalS9P1": "التقييمات في هذا الموقع هي تقييمات المستخدمين — ترتيب للرأي العام. وهي ليست استطلاع رأي، ولا تُقدَّم أبدًا على أنها كذلك. بموجب المادة 53 من قانون الانتخاب والإقالة في جمهورية الصين، لا يجوز لأي شخص نشر بيانات استطلاعات الرأي أو الإبلاغ عنها أو نشرها أو التعليق عليها أو اقتباسها خلال الأيام العشرة التي تسبق التصويت وحتى انتهائه. وتعتبر لجنة الانتخابات المركزية الآراء العامة المجمّعة بيانات استطلاعات، لذا يخفي هذا الموقع تلقائيًا خلال فترة الصمت التقييمات المجمّعة — النسبة الإيجابية، النقاط، الدرجات، والترتيب — لسياسيي جمهورية الصين (تايوان). تبقى منشورات المستخدمين الفردية ظاهرة: فهي آراء شخصية، وليست بيانات استطلاعات مجمّعة.",
  "legalS9P2": "يعاقَب على مخالفة المادة 53 بغرامة تتراوح بين 500,000 و5,000,000 دولار تايواني جديد (المادة 110). تُحدَّد تواريخ الصمت في إعدادات الموقع وتُحدَّث عندما تعلن لجنة الانتخابات المركزية عن موعد الانتخابات. الانتخابات المقبلة المقررة هي الانتخابات الرئاسية والتشريعية لجمهورية الصين في يناير 2028 (سيتم الإعلان عن موعد التصويت الدقيق من قبل اللجنة).",
},
"ru": {
  "blackoutNote": "Рейтинги скрыты на период предвыборного молчания.",
  "blackoutBanner": "Согласно статье 53 Закона о выборах и отзыве, в течение 10 дней до голосования и до его окончания запрещена публикация данных опросов. В этот период сайт автоматически скрывает агрегированные рейтинги этого политика (доля положительных оценок, баллы, оценки и позиции в рейтинге). Отдельные публикации остаются видимыми.",
  "legalS9Title": "Предвыборное молчание на Тайване (Китайская Республика)",
  "legalS9P1": "Рейтинги на этом сайте — это оценки пользователей, рейтинг общественного мнения. Это не опрос, и они никогда не подаются как опрос. Согласно статье 53 Закона о выборах и отзыве Китайской Республики, никто не может публиковать, сообщать, распространять, комментировать или цитировать данные опросов в течение 10 дней до голосования и до его окончания. Центральная избирательная комиссия считает агрегированные общественные мнения данными опросов, поэтому в период молчания сайт автоматически скрывает агрегированные рейтинги — долю положительных оценок, баллы, оценки и позиции — политиков Китайской Республики (Тайвань). Отдельные публикации пользователей остаются видимыми: это личные мнения, а не агрегированные данные опросов.",
  "legalS9P2": "Нарушение статьи 53 влечёт штраф от 500 000 до 5 000 000 новых тайваньских долларов (статья 110). Даты молчания задаются в настройках сайта и обновляются, когда Центральная избирательная комиссия объявляет дату выборов. Следующие запланированные выборы — президентские и парламентские выборы Китайской Республики в январе 2028 года (точная дата голосования будет объявлена Комиссией).",
},
"uk": {
  "blackoutNote": "Рейтинги приховано на період передвиборчої тиші.",
  "blackoutBanner": "Згідно зі статтею 53 Закону про вибори та відкликання, протягом 10 днів до голосування і до його завершення заборонено публікувати дані опитувань. У цей період сайт автоматично приховує агреговані рейтинги цього політика (частку позитивних оцінок, бали, оцінки та позиції в рейтингу). Окремі публікації залишаються видимими.",
  "legalS9Title": "Передвиборча тиша на Тайвані (Китайська Республіка)",
  "legalS9P1": "Рейтинги на цьому сайті — це оцінки користувачів, рейтинг громадської думки. Це не опитування, і вони ніколи не подаються як опитування. Згідно зі статтею 53 Закону про вибори та відкликання Китайської Республіки, ніхто не може публікувати, повідомляти, поширювати, коментувати чи цитувати дані опитувань протягом 10 днів до голосування і до його завершення. Центральна виборча комісія вважає агреговані громадські думки даними опитувань, тому в період тиші сайт автоматично приховує агреговані рейтинги — частку позитивних оцінок, бали, оцінки та позиції — політиків Китайської Республіки (Тайвань). Окремі публікації користувачів залишаються видимими: це особисті думки, а не агреговані дані опитувань.",
  "legalS9P2": "Порушення статті 53 тягне штраф від 500 000 до 5 000 000 нових тайванських доларів (стаття 110). Дати тиші задаються в налаштуваннях сайту й оновлюються, коли Центральна виборча комісія оголошує дату виборів. Наступні заплановані вибори — президентські та парламентські вибори Китайської Республіки в січні 2028 року (точну дату голосування оголосить Комісія).",
},
"fa": {
  "blackoutNote": "امتیازها در دوره سکوت انتخاباتی موقتاً پنهان است.",
  "blackoutBanner": "بر اساس ماده ۵۳ قانون انتخابات و عزل، انتشار داده‌های نظرسنجی در ۱۰ روز پیش از رأی‌گیری تا پایان رأی‌گیری ممنوع است. در این دوره، این سایت به‌صورت خودکار امتیازهای تجمیعی این سیاستمدار (درصد مثبت، امتیازها، درجه‌ها و رتبه‌ها) را پنهان می‌کند. پست‌های فردی همچنان قابل مشاهده‌اند.",
  "legalS9Title": "سکوت انتخاباتی در تایوان (جمهوری چین)",
  "legalS9P1": "امتیازهای این سایت، امتیازهای کاربران است — رتبه‌بندی افکار عمومی. این‌ها نظرسنجی نیستند و هرگز به‌عنوان نظرسنجی ارائه نمی‌شوند. بر اساس ماده ۵۳ قانون انتخابات و عزل جمهوری چین، هیچ‌کس نمی‌تواند داده‌های نظرسنجی را در ۱۰ روز پیش از رأی‌گیری تا پایان رأی‌گیری منتشر، گزارش، پخش، تفسیر یا نقل کند. کمیسیون مرکزی انتخابات، نظرات عمومی تجمیع‌شده را داده نظرسنجی می‌داند؛ بنابراین در دوره سکوت، این سایت به‌صورت خودکار امتیازهای تجمیعی — درصد مثبت، امتیازها، درجه‌ها و رتبه‌ها — سیاستمداران جمهوری چین (تایوان) را پنهان می‌کند. پست‌های فردی کاربران همچنان قابل مشاهده‌اند: آن‌ها نظر شخصی‌اند، نه داده نظرسنجی تجمیع‌شده.",
  "legalS9P2": "نقض ماده ۵۳ جریمه‌ای از ۵۰۰٬۰۰۰ تا ۵٬۰۰۰٬۰۰۰ دلار جدید تایوان در پی دارد (ماده ۱۱۰). تاریخ‌های سکوت در تنظیمات سایت تعیین و هنگام اعلام تاریخ انتخابات از سوی کمیسیون مرکزی انتخابات به‌روز می‌شوند. انتخابات بعدی برنامه‌ریزی‌شده، انتخابات ریاست‌جمهوری و قانون‌گذاری جمهوری چین در ژانویه ۲۰۲۸ است (تاریخ دقیق رأی‌گیری را کمیسیون اعلام خواهد کرد).",
},
"pt": {
  "blackoutNote": "Avaliações pausadas durante o período de silêncio eleitoral.",
  "blackoutBanner": "Nos termos do artigo 53 da Lei de Eleição e Revogação, é proibido publicar dados de pesquisas nos 10 dias anteriores à votação, até o fim da votação. Nesse período, este site oculta automaticamente as avaliações agregadas deste político (percentual positivo, pontuações, notas e rankings). As publicações individuais permanecem visíveis.",
  "legalS9Title": "Silêncio eleitoral em Taiwan (República da China)",
  "legalS9P1": "As avaliações deste site são avaliações de usuários — um ranking da opinião pública. Não são uma pesquisa e nunca são apresentadas como tal. Nos termos do artigo 53 da Lei de Eleição e Revogação da República da China, ninguém pode publicar, relatar, divulgar, comentar ou citar dados de pesquisas nos 10 dias anteriores à votação, até o fim da votação. A Comissão Eleitoral Central considera as opiniões públicas agregadas como dados de pesquisas; durante o silêncio, este site oculta automaticamente as avaliações agregadas — percentual positivo, pontuações, notas e rankings — dos políticos da República da China (Taiwan). As publicações individuais dos usuários permanecem visíveis: são opiniões pessoais, não dados de pesquisas agregados.",
  "legalS9P2": "Violar o artigo 53 acarreta multa de NT$500.000 a NT$5.000.000 (artigo 110). As datas do silêncio são definidas na configuração do site e atualizadas quando a Comissão Eleitoral Central anuncia uma data de eleição. A próxima eleição programada é a eleição presidencial e legislativa da República da China em janeiro de 2028 (data exata da votação a ser anunciada pela Comissão).",
},
"it": {
  "blackoutNote": "Valutazioni sospese durante il periodo di silenzio elettorale.",
  "blackoutBanner": "Ai sensi dell'articolo 53 della Legge su elezione e revoca, è vietato pubblicare dati di sondaggi nei 10 giorni precedenti il voto, fino alla chiusura delle votazioni. In questo periodo, questo sito nasconde automaticamente le valutazioni aggregate di questo politico (percentuale positiva, punteggi, voti e classifiche). I singoli post restano visibili.",
  "legalS9Title": "Silenzio elettorale a Taiwan (Repubblica di Cina)",
  "legalS9P1": "Le valutazioni su questo sito sono valutazioni degli utenti — una classifica dell'opinione pubblica. Non sono un sondaggio e non vengono mai presentate come tali. Ai sensi dell'articolo 53 della Legge su elezione e revoca della Repubblica di Cina, nessuno può pubblicare, riportare, diffondere, commentare o citare dati di sondaggi nei 10 giorni precedenti il voto, fino alla chiusura delle votazioni. La Commissione elettorale centrale considera le opinioni pubbliche aggregate come dati di sondaggi; durante il silenzio, questo sito nasconde automaticamente le valutazioni aggregate — percentuale positiva, punteggi, voti e classifiche — dei politici della Repubblica di Cina (Taiwan). I singoli post degli utenti restano visibili: sono opinioni personali, non dati di sondaggi aggregati.",
  "legalS9P2": "La violazione dell'articolo 53 comporta una multa da NT$500.000 a NT$5.000.000 (articolo 110). Le date del silenzio sono impostate nella configurazione del sito e aggiornate quando la Commissione elettorale centrale annuncia una data di elezione. La prossima elezione in programma è l'elezione presidenziale e legislativa della Repubblica di Cina nel gennaio 2028 (data esatta del voto da annunciare da parte della Commissione).",
},
"de": {
  "blackoutNote": "Bewertungen während der Wahlsperrfrist pausiert.",
  "blackoutBanner": "Nach Artikel 53 des Wahl- und Abberufungsgesetzes dürfen in den 10 Tagen vor der Wahl bis zum Ende der Abstimmung keine Umfragedaten veröffentlicht werden. In diesem Zeitraum blendet diese Seite die aggregierten Bewertungen dieses Politikers (Positivanteil, Punkte, Noten und Ranglisten) automatisch aus. Einzelne Beiträge bleiben sichtbar.",
  "legalS9Title": "Wahlsperrfrist in Taiwan (Republik China)",
  "legalS9P1": "Die Bewertungen auf dieser Seite sind Nutzerbewertungen — eine Rangliste der öffentlichen Meinung. Sie sind keine Umfrage und werden nie als solche dargestellt. Nach Artikel 53 des Wahl- und Abberufungsgesetzes der Republik China darf niemand in den 10 Tagen vor der Wahl bis zum Ende der Abstimmung Umfragedaten veröffentlichen, berichten, verbreiten, kommentieren oder zitieren. Die Zentrale Wahlkommission behandelt aggregierte öffentliche Meinungen als Umfragedaten; während der Sperrfrist blendet diese Seite daher automatisch die aggregierten Bewertungen — Positivanteil, Punkte, Noten und Ranglisten — für Politiker der Republik China (Taiwan) aus. Einzelne Nutzerbeiträge bleiben sichtbar: Sie sind persönliche Meinungen, keine aggregierten Umfragedaten.",
  "legalS9P2": "Ein Verstoß gegen Artikel 53 wird mit einer Geldstrafe von NT$500.000 bis NT$5.000.000 geahndet (Artikel 110). Die Sperrfristen werden in der Konfiguration der Seite festgelegt und aktualisiert, sobald die Zentrale Wahlkommission einen Wahltermin bekannt gibt. Die nächste geplante Wahl ist die Präsidentschafts- und Parlamentswahl der Republik China im Januar 2028 (genaues Wahldatum wird von der Kommission noch bekannt gegeben).",
},
"he": {
  "blackoutNote": "הדירוגים מושהים במהלך תקופת הדממה לפני הבחירות.",
  "blackoutBanner": "לפי סעיף 53 לחוק הבחירות וההדחה, אסור לפרסם נתוני סקרים ב-10 הימים שלפני ההצבעה ועד לסיומה. בתקופה זו האתר מסתיר אוטומטית את הדירוגים המצטברים של פוליטיקאי זה (אחוז חיובי, ניקוד, ציונים ודירוגים). הפוסטים האישיים נשארים גלויים.",
  "legalS9Title": "דממת בחירות בטייוואן (הרפובליקה הסינית)",
  "legalS9P1": "הדירוגים באתר זה הם דירוגי משתמשים — טבלת דעת קהל. הם אינם סקר, ולעולם אינם מוצגים ככאלה. לפי סעיף 53 לחוק הבחירות וההדחה של הרפובליקה הסינית, איש אינו רשאי לפרסם, לדווח, להפיץ, להגיב או לצטט נתוני סקרים ב-10 הימים שלפני ההצבעה ועד לסיומה. ועדת הבחירות המרכזית רואה בדעות ציבור מצטברות נתוני סקרים, ולכן בתקופת הדממה האתר מסתיר אוטומטית את הדירוגים המצטברים — אחוז חיובי, ניקוד, ציונים ודירוגים — של פוליטיקאי הרפובליקה הסינית (טייוואן). פוסטים אישיים של משתמשים נשארים גלויים: אלה דעות אישיות, לא נתוני סקרים מצטברים.",
  "legalS9P2": "הפרת סעיף 53 גוררת קנס של 500,000 עד 5,000,000 דולר טייוואני חדש (סעיף 110). תאריכי הדממה נקבעים בהגדרות האתר ומתעדכנים כאשר ועדת הבחירות המרכזית מכריזה על מועד בחירות. הבחירות הבאות המתוכננות הן הבחירות לנשיאות ולפרלמנט של הרפובליקה הסינית בינואר 2028 (מועד ההצבעה המדויק יפורסם על ידי הוועדה).",
},
"ja": {
  "blackoutNote": "選挙の公表禁止期間中、評価は一時非表示です。",
  "blackoutBanner": "選挙及び罷免法第53条により、投票日の10日前から投票終了まで、世論調査データの公表は禁止されています。この期間中、この政治家の集計評価（支持率・スコア・グレード・順位）は自動的に非表示となります。以下の個々の投稿は引き続き閲覧できます。",
  "legalS9Title": "台湾の選挙公表禁止期間（中華民国）",
  "legalS9P1": "本サイトの評価はユーザーによる評価（世論ランキング）であり、世論調査ではありません。中華民国公職人員選挙罷免法第53条は、投票日の10日前から投票終了まで、候補者や選挙に関する世論調査データの発表・報道・拡散・論評・引用を禁じています。中央選挙委員会は、国民の意見を集計して公開するものを世論調査データとみなすため、禁止期間中は中華民国（台湾）の政治家について、支持率・スコア・グレード・順位などの集計評価を自動的に非表示にします。個々のユーザー投稿は引き続き表示されます。これは個人の意見であり、集計された世論調査データではありません。",
  "legalS9P2": "第53条違反には50万〜500万ニュー台湾ドルの罰金が科されます（第110条）。禁止期間の日程はサイトの設定で管理され、中央選挙委員会が選挙日を発表した際に更新されます。次回予定されている選挙は2028年1月の中華民国総統・立法委員選挙です（正確な投票日は委員会の発表待ち）。",
},
"ko": {
  "blackoutNote": "선거 여론조사 공표 금지 기간에는 평점이 표시되지 않습니다.",
  "blackoutBanner": "선거 및 소환법 제53조에 따라 투표일 10일 전부터 투표 종료 시까지 여론조사 자료의 공표가 금지됩니다. 이 기간에는 해당 정치인의 집계 평점(지지율·점수·등급·순위)이 자동으로 숨겨집니다. 아래의 개별 게시물은 계속 볼 수 있습니다.",
  "legalS9Title": "대만 선거 공표 금지 기간(중화민국)",
  "legalS9P1": "이 사이트의 평점은 사용자 평점, 즉 여론 순위이며 여론조사가 아닙니다. 중화민국 공직인원 선거 파면법 제53조는 투표일 10일 전부터 투표 종료 시까지 후보자나 선거에 관한 여론조사 자료를 발표·보도·유포·논평·인용하는 것을 금지합니다. 중앙선거위원회는 국민 의견을 집계해 공개하는 것을 여론조사 자료로 보기 때문에, 금지 기간에는 중화민국(대만) 정치인의 지지율·점수·등급·순위 등 집계 평점을 자동으로 숨깁니다. 개별 사용자 게시물은 계속 표시됩니다. 이는 개인 의견이지 집계된 여론조사 자료가 아닙니다.",
  "legalS9P2": "제53조 위반 시 50만~500만 신대만달러의 벌금이 부과됩니다(제110조). 금지 기간 일정은 사이트 설정에서 관리되며 중앙선거위원회가 선거일을 발표하면 업데이트됩니다. 다음 예정 선거는 2028년 1월 중화민국 총통·입법위원 선거입니다(정확한 투표일은 위원회 발표 대기 중).",
},
"hi": {
  "blackoutNote": "चुनाव प्रतिबंध अवधि के दौरान रेटिंग अस्थायी रूप से छिपी हैं।",
  "blackoutBanner": "चुनाव और प्रत्यावर्तन अधिनियम की धारा 53 के अनुसार, मतदान से 10 दिन पहले से मतदान समाप्त होने तक सर्वेक्षण डेटा प्रकाशित करना प्रतिबंधित है। इस अवधि में यह साइट इस राजनेता की समग्र रेटिंग (सकारात्मक प्रतिशत, अंक, ग्रेड और रैंकिंग) स्वतः छिपा देती है। व्यक्तिगत पोस्ट दिखाई देती रहती हैं।",
  "legalS9Title": "ताइवान चुनाव प्रतिबंध अवधि (चीन गणराज्य)",
  "legalS9P1": "इस साइट की रेटिंग उपयोगकर्ता रेटिंग हैं — जनमत की रैंकिंग। ये कोई सर्वेक्षण नहीं हैं और इन्हें कभी सर्वेक्षण के रूप में प्रस्तुत नहीं किया जाता। चीन गणराज्य के चुनाव और प्रत्यावर्तन अधिनियम की धारा 53 के अनुसार, कोई भी व्यक्ति मतदान से 10 दिन पहले से मतदान समाप्त होने तक सर्वेक्षण डेटा प्रकाशित, रिपोर्ट, प्रसारित, टिप्पणी या उद्धृत नहीं कर सकता। केंद्रीय चुनाव आयोग समग्र जनमत को सर्वेक्षण डेटा मानता है, इसलिए प्रतिबंध अवधि के दौरान यह साइट चीन गणराज्य (ताइवान) के राजनेताओं की समग्र रेटिंग — सकारात्मक प्रतिशत, अंक, ग्रेड और रैंकिंग — स्वतः छिपा देती है। उपयोगकर्ताओं की व्यक्तिगत पोस्ट दिखाई देती रहती हैं: वे व्यक्तिगत राय हैं, समग्र सर्वेक्षण डेटा नहीं।",
  "legalS9P2": "धारा 53 का उल्लंघन करने पर NT$500,000 से NT$5,000,000 तक का जुर्माना लगता है (धारा 110)। प्रतिबंध की तिथियाँ साइट की सेटिंग में तय की जाती हैं और केंद्रीय चुनाव आयोग द्वारा चुनाव तिथि घोषित किए जाने पर अपडेट की जाती हैं। अगला निर्धारित चुनाव जनवरी 2028 में चीन गणराज्य का राष्ट्रपति और विधायी चुनाव है (मतदान की सटीक तिथि आयोग द्वारा घोषित की जाएगी)।",
},
"ta": {
  "blackoutNote": "தேர்தல் அமைதி காலத்தில் மதிப்பீடுகள் தற்காலிகமாக மறைக்கப்பட்டுள்ளன.",
  "blackoutBanner": "தேர்தல் மற்றும் பதவி நீக்கச் சட்டத்தின் பிரிவு 53-ன் படி, வாக்களிப்புக்கு 10 நாட்களுக்கு முன்பிருந்து வாக்களிப்பு முடியும் வரை கருத்துக்கணிப்பு தரவுகளை வெளியிடுவது தடைசெய்யப்பட்டுள்ளது. இந்த காலத்தில் இந்தத் தளம் இந்த அரசியல்வாதியின் திரட்டப்பட்ட மதிப்பீடுகளை (நேர்மறை சதவீதம், மதிப்பெண்கள், தரங்கள், தரவரிசைகள்) தானாக மறைக்கிறது. தனிப்பட்ட பதிவுகள் தொடர்ந்து தெரியும்.",
  "legalS9Title": "தைவான் தேர்தல் அமைதி காலம் (சீனக் குடியரசு)",
  "legalS9P1": "இந்தத் தளத்தின் மதிப்பீடுகள் பயனர் மதிப்பீடுகள் — பொதுக் கருத்தின் தரவரிசை. அவை கருத்துக்கணிப்பு அல்ல, ஒருபோதும் அப்படி வழங்கப்படுவதில்லை. சீனக் குடியரசின் தேர்தல் மற்றும் பதவி நீக்கச் சட்டத்தின் பிரிவு 53-ன் படி, வாக்களிப்புக்கு 10 நாட்களுக்கு முன்பிருந்து வாக்களிப்பு முடியும் வரை யாரும் கருத்துக்கணிப்பு தரவுகளை வெளியிடவோ, அறிக்கையிடவோ, பரப்பவோ, கருத்து தெரிவிக்கவோ, மேற்கோள் காட்டவோ கூடாது. மத்திய தேர்தல் ஆணையம் திரட்டப்பட்ட பொதுக் கருத்துகளை கருத்துக்கணிப்பு தரவுகளாகக் கருதுகிறது, எனவே அமைதி காலத்தில் இந்தத் தளம் சீனக் குடியரசின் (தைவான்) அரசியல்வாதிகளின் திரட்டப்பட்ட மதிப்பீடுகளை — நேர்மறை சதவீதம், மதிப்பெண்கள், தரங்கள், தரவரிசைகள் — தானாக மறைக்கிறது. பயனர்களின் தனிப்பட்ட பதிவுகள் தொடர்ந்து தெரியும்: அவை தனிப்பட்ட கருத்துகள், திரட்டப்பட்ட கருத்துக்கணிப்பு தரவுகள் அல்ல.",
  "legalS9P2": "பிரிவு 53-ஐ மீறுவோருக்கு NT$500,000 முதல் NT$5,000,000 வரை அபராதம் விதிக்கப்படும் (பிரிவு 110). அமைதி தேதிகள் தளத்தின் அமைப்புகளில் குறிப்பிடப்பட்டு, மத்திய தேர்தல் ஆணையம் தேர்தல் தேதியை அறிவிக்கும்போது புதுப்பிக்கப்படும். அடுத்த திட்டமிடப்பட்ட தேர்தல் 2028 ஜனவரியில் நடைபெறும் சீனக் குடியரசின் ஜனாதிபதி மற்றும் சட்டமன்றத் தேர்தல் ஆகும் (சரியான வாக்களிப்பு தேதியை ஆணையம் அறிவிக்கும்).",
},
"vi": {
  "blackoutNote": "Xếp hạng tạm ẩn trong thời gian cấm công bố thăm dò bầu cử.",
  "blackoutBanner": "Theo Điều 53 của Luật Bầu cử và Bãi nhiệm, việc công bố dữ liệu thăm dò bị cấm trong 10 ngày trước ngày bỏ phiếu cho đến khi kết thúc bỏ phiếu. Trong thời gian này, trang web sẽ tự động ẩn xếp hạng tổng hợp của chính trị gia này (tỷ lệ tích cực, điểm số, hạng và thứ hạng). Các bài đăng cá nhân vẫn hiển thị.",
  "legalS9Title": "Thời gian cấm công bố thăm dò bầu cử Đài Loan (Trung Hoa Dân Quốc)",
  "legalS9P1": "Xếp hạng trên trang web này là xếp hạng của người dùng — bảng xếp hạng dư luận. Chúng không phải là thăm dò ý kiến và không bao giờ được trình bày như vậy. Theo Điều 53 của Luật Bầu cử và Bãi nhiệm của Trung Hoa Dân Quốc, không ai được công bố, báo cáo, phổ biến, bình luận hoặc trích dẫn dữ liệu thăm dò trong 10 ngày trước ngày bỏ phiếu cho đến khi kết thúc bỏ phiếu. Ủy ban Bầu cử Trung ương coi ý kiến công chúng tổng hợp là dữ liệu thăm dò, vì vậy trong thời gian cấm, trang web sẽ tự động ẩn xếp hạng tổng hợp — tỷ lệ tích cực, điểm số, hạng và thứ hạng — của các chính trị gia Trung Hoa Dân Quốc (Đài Loan). Các bài đăng cá nhân của người dùng vẫn hiển thị: đó là ý kiến cá nhân, không phải dữ liệu thăm dò tổng hợp.",
  "legalS9P2": "Vi phạm Điều 53 bị phạt từ NT$500.000 đến NT$5.000.000 (Điều 110). Ngày cấm được đặt trong cấu hình của trang web và cập nhật khi Ủy ban Bầu cử Trung ương công bố ngày bầu cử. Cuộc bầu cử tiếp theo dự kiến là bầu cử tổng thống và lập pháp của Trung Hoa Dân Quốc vào tháng 1 năm 2028 (ngày bỏ phiếu chính xác sẽ do Ủy ban công bố).",
},
"th": {
  "blackoutNote": "คะแนนถูกซ่อนชั่วคราวในช่วงห้ามเผยแพร่ผลสำรวจเลือกตั้ง",
  "blackoutBanner": "ตามมาตรา 53 ของกฎหมายการเลือกตั้งและการถอดถอน ห้ามเผยแพร่ข้อมูลผลสำรวจในช่วง 10 วันก่อนวันลงคะแนนจนถึงสิ้นสุดการลงคะแนน ในช่วงนี้ เว็บไซต์จะซ่อนคะแนนรวมของนักการเมืองท่านนี้โดยอัตโนมัติ (เปอร์เซ็นต์เชิงบวก คะแนน เกรด และอันดับ) โพสต์ส่วนบุคคลยังคงแสดงอยู่",
  "legalS9Title": "ช่วงห้ามเผยแพร่ผลสำรวจเลือกตั้งของไต้หวัน (สาธารณรัฐจีน)",
  "legalS9P1": "คะแนนบนเว็บไซต์นี้คือคะแนนจากผู้ใช้ — อันดับความคิดเห็นของประชาชน ไม่ใช่ผลสำรวจ และจะไม่ถูกนำเสนอว่าเป็นผลสำรวจ ตามมาตรา 53 ของกฎหมายการเลือกตั้งและการถอดถอนของสาธารณรัฐจีน ห้ามผู้ใดเผยแพร่ รายงาน เผยแพร่ต่อ แสดงความคิดเห็น หรืออ้างอิงข้อมูลผลสำรวจในช่วง 10 วันก่อนวันลงคะแนนจนถึงสิ้นสุดการลงคะแนน คณะกรรมการการเลือกตั้งกลางถือว่าความคิดเห็นของประชาชนที่รวบรวมไว้เป็นข้อมูลผลสำรวจ ดังนั้นในช่วงห้ามนี้ เว็บไซต์จะซ่อนคะแนนรวมโดยอัตโนมัติ — เปอร์เซ็นต์เชิงบวก คะแนน เกรด และอันดับ — ของนักการเมืองสาธารณรัฐจีน (ไต้หวัน) โพสต์ส่วนบุคคลของผู้ใช้ยังคงแสดงอยู่ ซึ่งเป็นความคิดเห็นส่วนบุคคล ไม่ใช่ข้อมูลผลสำรวจที่รวบรวมไว้",
  "legalS9P2": "การฝ่าฝืนมาตรา 53 มีโทษปรับตั้งแต่ NT$500,000 ถึง NT$5,000,000 (มาตรา 110) วันที่ห้ามจะถูกตั้งค่าในการตั้งค่าเว็บไซต์และอัปเดตเมื่อคณะกรรมการการเลือกตั้งกลางประกาศวันเลือกตั้ง การเลือกตั้งครั้งต่อไปที่กำหนดไว้คือการเลือกตั้งประธานาธิบดีและสภานิติบัญญัติของสาธารณรัฐจีนในเดือนมกราคม 2028 (วันลงคะแนนที่แน่นอนจะประกาศโดยคณะกรรมการ)",
},
"id": {
  "blackoutNote": "Peringkat dijeda selama masa tenang pemilu.",
  "blackoutBanner": "Berdasarkan Pasal 53 Undang-Undang Pemilihan dan Pemberhentian, dilarang mempublikasikan data jajak pendapat dalam 10 hari sebelum pemungutan suara hingga pemungutan suara berakhir. Selama masa ini, situs ini secara otomatis menyembunyikan peringkat agregat politisi ini (persentase positif, skor, nilai, dan peringkat). Postingan individu tetap terlihat.",
  "legalS9Title": "Masa tenang pemilu Taiwan (Republik Tiongkok)",
  "legalS9P1": "Peringkat di situs ini adalah peringkat pengguna — papan peringkat opini publik. Peringkat ini bukan jajak pendapat dan tidak pernah disajikan sebagai jajak pendapat. Berdasarkan Pasal 53 Undang-Undang Pemilihan dan Pemberhentian Republik Tiongkok, tidak seorang pun boleh menerbitkan, melaporkan, menyebarluaskan, mengomentari, atau mengutip data jajak pendapat dalam 10 hari sebelum pemungutan suara hingga pemungutan suara berakhir. Komisi Pemilihan Pusat menganggap opini publik yang diagregasi sebagai data jajak pendapat, sehingga selama masa tenang situs ini secara otomatis menyembunyikan peringkat agregat — persentase positif, skor, nilai, dan peringkat — para politisi Republik Tiongkok (Taiwan). Postingan individu pengguna tetap terlihat: itu adalah opini pribadi, bukan data jajak pendapat agregat.",
  "legalS9P2": "Pelanggaran Pasal 53 dikenai denda NT$500.000 hingga NT$5.000.000 (Pasal 110). Tanggal masa tenang diatur dalam konfigurasi situs dan diperbarui ketika Komisi Pemilihan Pusat mengumumkan tanggal pemilihan. Pemilihan berikutnya yang dijadwalkan adalah pemilihan presiden dan legislatif Republik Tiongkok pada Januari 2028 (tanggal pemungutan suara yang tepat akan diumumkan oleh Komisi).",
},
"tr": {
  "blackoutNote": "Seçim yasak döneminde derecelendirmeler duraklatıldı.",
  "blackoutBanner": "Seçim ve Görevden Alma Yasası'nın 53. maddesine göre, oylamadan önceki 10 gün boyunca oylama bitene kadar anket verisi yayımlamak yasaktır. Bu dönemde site, bu siyasetçinin toplu derecelendirmelerini (olumlu oran, puanlar, notlar ve sıralamalar) otomatik olarak gizler. Bireysel gönderiler görünmeye devam eder.",
  "legalS9Title": "Tayvan seçim yasak dönemi (Çin Cumhuriyeti)",
  "legalS9P1": "Bu sitedeki derecelendirmeler kullanıcı derecelendirmeleridir — kamuoyu sıralaması. Bunlar bir anket değildir ve asla anket olarak sunulmaz. Çin Cumhuriyeti Seçim ve Görevden Alma Yasası'nın 53. maddesine göre, hiç kimse oylamadan önceki 10 gün boyunca oylama bitene kadar anket verisi yayımlayamaz, bildiremez, yayamaz, yorumlayamaz veya alıntılayamaz. Merkez Seçim Komisyonu, toplanmış kamuoyu görüşlerini anket verisi sayar; bu nedenle yasak döneminde site, Çin Cumhuriyeti (Tayvan) siyasetçilerinin toplu derecelendirmelerini — olumlu oran, puanlar, notlar ve sıralamalar — otomatik olarak gizler. Kullanıcıların bireysel gönderileri görünmeye devam eder: bunlar kişisel görüştür, toplu anket verisi değildir.",
  "legalS9P2": "53. maddenin ihlali 500.000 ila 5.000.000 Yeni Tayvan doları para cezasına tabidir (Madde 110). Yasak tarihleri sitenin yapılandırmasında belirlenir ve Merkez Seçim Komisyonu bir seçim tarihi açıkladığında güncellenir. Bir sonraki planlanan seçim, Ocak 2028'de yapılacak Çin Cumhuriyeti cumhurbaşkanlığı ve yasama seçimidir (kesin oylama tarihi Komisyon tarafından açıklanacaktır).",
},
"fil": {
  "blackoutNote": "Naka-pause ang mga rating sa panahon ng election blackout.",
  "blackoutBanner": "Ayon sa Article 53 ng Election and Recall Act, bawal maglathala ng datos ng survey sa loob ng 10 araw bago ang botohan hanggang sa matapos ito. Sa panahong ito, awtomatikong itinatago ng site na ito ang pinagsama-samang rating ng politiko na ito (positibong porsyento, iskor, grado, at ranggo). Nananatiling nakikita ang mga indibidwal na post.",
  "legalS9Title": "Election blackout sa Taiwan (Republic of China)",
  "legalS9P1": "Ang mga rating sa site na ito ay mga rating ng user — isang leaderboard ng opinyon ng publiko. Hindi ito survey, at hindi ito kailanman ipinapakita bilang survey. Ayon sa Article 53 ng Election and Recall Act ng Republic of China, walang sinuman ang maaaring maglathala, mag-ulat, magpakalat, magkomento, o sumipi ng datos ng survey sa loob ng 10 araw bago ang botohan hanggang sa matapos ito. Itinuturing ng Central Election Commission ang pinagsama-samang opinyon ng publiko bilang datos ng survey, kaya sa panahon ng blackout, awtomatikong itinatago ng site na ito ang pinagsama-samang rating — positibong porsyento, iskor, grado, at ranggo — ng mga politiko ng Republic of China (Taiwan). Nananatiling nakikita ang mga indibidwal na post ng user: personal na opinyon ang mga ito, hindi pinagsama-samang datos ng survey.",
  "legalS9P2": "Ang paglabag sa Article 53 ay may multang NT$500,000 hanggang NT$5,000,000 (Article 110). Ang mga petsa ng blackout ay nakatakda sa configuration ng site at ina-update kapag nag-anunsyo ang Central Election Commission ng petsa ng halalan. Ang susunod na nakatakdang halalan ay ang presidential at legislative election ng Republic of China sa Enero 2028 (ang eksaktong petsa ng botohan ay iaanunsyo ng Komisyon).",
},
"pl": {
  "blackoutNote": "Oceny wstrzymane w okresie ciszy wyborczej.",
  "blackoutBanner": "Zgodnie z art. 53 ustawy o wyborach i odwołaniu, w ciągu 10 dni przed głosowaniem, do jego zakończenia, zabronione jest publikowanie danych sondażowych. W tym okresie strona automatycznie ukrywa zagregowane oceny tego polityka (udział pozytywny, punkty, oceny i rankingi). Indywidualne wpisy pozostają widoczne.",
  "legalS9Title": "Cisza wyborcza na Tajwanie (Republika Chińska)",
  "legalS9P1": "Oceny na tej stronie to oceny użytkowników — ranking opinii publicznej. Nie są sondażem i nigdy nie są przedstawiane jako sondaż. Zgodnie z art. 53 ustawy o wyborach i odwołaniu Republiki Chińskiej, nikt nie może publikować, relacjonować, rozpowszechniać, komentować ani cytować danych sondażowych w ciągu 10 dni przed głosowaniem, do jego zakończenia. Centralna Komisja Wyborcza uznaje zagregowane opinie publiczne za dane sondażowe, dlatego w okresie ciszy strona automatycznie ukrywa zagregowane oceny — udział pozytywny, punkty, oceny i rankingi — polityków Republiki Chińskiej (Tajwanu). Indywidualne wpisy użytkowników pozostają widoczne: to osobiste opinie, a nie zagregowane dane sondażowe.",
  "legalS9P2": "Naruszenie art. 53 grozi grzywną od 500 000 do 5 000 000 dolarów tajwańskich (art. 110). Daty ciszy są ustawione w konfiguracji strony i aktualizowane, gdy Centralna Komisja Wyborcza ogłosi datę wyborów. Następne zaplanowane wybory to wybory prezydenckie i parlamentarne Republiki Chińskiej w styczniu 2028 r. (dokładna data głosowania zostanie ogłoszona przez Komisję).",
},
"nl": {
  "blackoutNote": "Beoordelingen gepauzeerd tijdens de verkiezingsblack-out.",
  "blackoutBanner": "Op grond van artikel 53 van de Kies- en Herroepingswet is het verboden om peilingsgegevens te publiceren in de 10 dagen vóór de stemming, tot het einde van de stemming. In deze periode verbergt deze site automatisch de geaggregeerde beoordelingen van deze politicus (positief percentage, scores, cijfers en ranglijsten). Individuele berichten blijven zichtbaar.",
  "legalS9Title": "Verkiezingsblack-out in Taiwan (Republiek China)",
  "legalS9P1": "De beoordelingen op deze site zijn gebruikersbeoordelingen — een ranglijst van de publieke opinie. Het zijn geen peilingen en ze worden nooit als zodanig gepresenteerd. Op grond van artikel 53 van de Kies- en Herroepingswet van de Republiek China mag niemand peilingsgegevens publiceren, rapporteren, verspreiden, becommentariëren of citeren in de 10 dagen vóór de stemming, tot het einde van de stemming. De Centrale Kiescommissie beschouwt geaggregeerde publieke opinies als peilingsgegevens; daarom verbergt deze site tijdens de black-out automatisch de geaggregeerde beoordelingen — positief percentage, scores, cijfers en ranglijsten — van politici van de Republiek China (Taiwan). Individuele berichten van gebruikers blijven zichtbaar: dat zijn persoonlijke meningen, geen geaggregeerde peilingsgegevens.",
  "legalS9P2": "Overtreding van artikel 53 wordt bestraft met een boete van NT$500.000 tot NT$5.000.000 (artikel 110). De black-outdata worden ingesteld in de configuratie van de site en bijgewerkt wanneer de Centrale Kiescommissie een verkiezingsdatum aankondigt. De volgende geplande verkiezing is de presidents- en parlementsverkiezing van de Republiek China in januari 2028 (exacte stemdatum wordt door de Commissie aangekondigd).",
},
"el": {
  "blackoutNote": "Οι αξιολογήσεις έχουν ανασταλεί κατά την περίοδο απαγόρευσης δημοσίευσης δημοσκοπήσεων.",
  "blackoutBanner": "Σύμφωνα με το άρθρο 53 του Νόμου περί Εκλογών και Ανάκλησης, απαγορεύεται η δημοσίευση δεδομένων δημοσκοπήσεων τις 10 ημέρες πριν από την ψηφοφορία έως το τέλος της. Κατά την περίοδο αυτή, ο ιστότοπος αποκρύπτει αυτόματα τις συγκεντρωτικές αξιολογήσεις αυτού του πολιτικού (θετικό ποσοστό, βαθμολογίες, βαθμοί και κατατάξεις). Οι μεμονωμένες αναρτήσεις παραμένουν ορατές.",
  "legalS9Title": "Απαγόρευση δημοσίευσης δημοσκοπήσεων στην Ταϊβάν (Δημοκρατία της Κίνας)",
  "legalS9P1": "Οι αξιολογήσεις σε αυτόν τον ιστότοπο είναι αξιολογήσεις χρηστών — μια κατάταξη της κοινής γνώμης. Δεν είναι δημοσκόπηση και ποτέ δεν παρουσιάζονται ως τέτοια. Σύμφωνα με το άρθρο 53 του Νόμου περί Εκλογών και Ανάκλησης της Δημοκρατίας της Κίνας, κανείς δεν μπορεί να δημοσιεύει, να αναφέρει, να διαδίδει, να σχολιάζει ή να παραθέτει δεδομένα δημοσκοπήσεων τις 10 ημέρες πριν από την ψηφοφορία έως το τέλος της. Η Κεντρική Εκλογική Επιτροπή θεωρεί τις συγκεντρωτικές δημόσιες γνώμες ως δεδομένα δημοσκοπήσεων· επομένως, κατά την περίοδο απαγόρευσης, ο ιστότοπος αποκρύπτει αυτόματα τις συγκεντρωτικές αξιολογήσεις — θετικό ποσοστό, βαθμολογίες, βαθμοί και κατατάξεις — των πολιτικών της Δημοκρατίας της Κίνας (Ταϊβάν). Οι μεμονωμένες αναρτήσεις χρηστών παραμένουν ορατές: είναι προσωπικές απόψεις, όχι συγκεντρωτικά δεδομένα δημοσκοπήσεων.",
  "legalS9P2": "Η παραβίαση του άρθρου 53 επισύρει πρόστιμο από 500.000 έως 5.000.000 δολάρια Νέας Ταϊβάν (άρθρο 110). Οι ημερομηνίες απαγόρευσης ορίζονται στη διαμόρφωση του ιστότοπου και ενημερώνονται όταν η Κεντρική Εκλογική Επιτροπή ανακοινώνει ημερομηνία εκλογών. Οι επόμενες προγραμματισμένες εκλογές είναι οι προεδρικές και βουλευτικές εκλογές της Δημοκρατίας της Κίνας τον Ιανουάριο του 2028 (η ακριβής ημερομηνία ψηφοφορίας θα ανακοινωθεί από την Επιτροπή).",
},
"ro": {
  "blackoutNote": "Evaluările sunt suspendate în perioada de interdicție electorală.",
  "blackoutBanner": "Conform articolului 53 din Legea privind alegerile și revocarea, este interzisă publicarea datelor sondajelor în cele 10 zile dinaintea votării, până la încheierea acesteia. În această perioadă, site-ul ascunde automat evaluările agregate ale acestui politician (procent pozitiv, scoruri, note și clasamente). Postările individuale rămân vizibile.",
  "legalS9Title": "Interdicția electorală din Taiwan (Republica Chineză)",
  "legalS9P1": "Evaluările de pe acest site sunt evaluări ale utilizatorilor — un clasament al opiniei publice. Nu sunt un sondaj și nu sunt niciodată prezentate ca atare. Conform articolului 53 din Legea privind alegerile și revocarea a Republicii Chineze, nimeni nu poate publica, raporta, difuza, comenta sau cita date ale sondajelor în cele 10 zile dinaintea votării, până la încheierea acesteia. Comisia Electorală Centrală consideră opiniile publice agregate drept date ale sondajelor, astfel că în perioada de interdicție site-ul ascunde automat evaluările agregate — procent pozitiv, scoruri, note și clasamente — ale politicienilor Republicii Chineze (Taiwan). Postările individuale ale utilizatorilor rămân vizibile: sunt opinii personale, nu date agregate ale sondajelor.",
  "legalS9P2": "Încălcarea articolului 53 atrage o amendă de la 500.000 la 5.000.000 de dolari taiwanezi noi (articolul 110). Datele interdicției sunt setate în configurația site-ului și actualizate când Comisia Electorală Centrală anunță o dată a alegerilor. Următoarele alegeri programate sunt alegerile prezidențiale și legislative ale Republicii Chineze din ianuarie 2028 (data exactă a votării va fi anunțată de Comisie).",
},
"cs": {
  "blackoutNote": "Hodnocení jsou během volebního moratoria pozastavena.",
  "blackoutBanner": "Podle článku 53 zákona o volbách a odvolání je zakázáno zveřejňovat údaje průzkumů 10 dní před hlasováním až do jeho ukončení. V tomto období web automaticky skrývá agregovaná hodnocení tohoto politika (pozitivní podíl, body, známky a žebříčky). Jednotlivé příspěvky zůstávají viditelné.",
  "legalS9Title": "Volební moratorium na Tchaj-wanu (Čínská republika)",
  "legalS9P1": "Hodnocení na tomto webu jsou hodnocení uživatelů — žebříček veřejného mínění. Nejsou průzkumem a nikdy nejsou jako průzkum prezentována. Podle článku 53 zákona o volbách a odvolání Čínské republiky nesmí nikdo 10 dní před hlasováním až do jeho ukončení zveřejňovat, hlásit, šířit, komentovat ani citovat údaje průzkumů. Ústřední volební komise považuje agregované veřejné mínění za údaje průzkumů; během moratoria proto web automaticky skrývá agregovaná hodnocení — pozitivní podíl, body, známky a žebříčky — politiků Čínské republiky (Tchaj-wanu). Jednotlivé příspěvky uživatelů zůstávají viditelné: jsou to osobní názory, nikoli agregované údaje průzkumů.",
  "legalS9P2": "Porušení článku 53 se trestá pokutou od 500 000 do 5 000 000 nových tchajwanských dolarů (článek 110). Data moratoria jsou nastavena v konfiguraci webu a aktualizují se, jakmile Ústřední volební komise oznámí datum voleb. Další plánované volby jsou prezidentské a parlamentní volby Čínské republiky v lednu 2028 (přesné datum hlasování oznámí Komise).",
},
"hu": {
  "blackoutNote": "Az értékelések a választási tilalmi időszak alatt szünetelnek.",
  "blackoutBanner": "A választási és visszahívási törvény 53. cikke szerint tilos felmérési adatokat közzétenni a szavazás előtti 10 napban a szavazás végéig. Ebben az időszakban az oldal automatikusan elrejti e politikus összesített értékeléseit (pozitív arány, pontszámok, osztályzatok és rangsorok). Az egyéni bejegyzések továbbra is láthatók.",
  "legalS9Title": "Választási tilalmi időszak Tajvanon (Kínai Köztársaság)",
  "legalS9P1": "Az oldalon szereplő értékelések felhasználói értékelések — a közvélemény ranglistája. Nem felmérés, és soha nem is tüntetjük fel annak. A Kínai Köztársaság választási és visszahívási törvényének 53. cikke szerint senki sem tehet közzé, számolhat be, terjeszthet, kommentálhat vagy idézhet felmérési adatokat a szavazás előtti 10 napban a szavazás végéig. A Központi Választási Bizottság az összesített közvéleményt felmérési adatnak tekinti, ezért a tilalmi időszakban az oldal automatikusan elrejti a Kínai Köztársaság (Tajvan) politikusainak összesített értékeléseit — pozitív arány, pontszámok, osztályzatok és rangsorok. A felhasználók egyéni bejegyzései továbbra is láthatók: ezek személyes vélemények, nem összesített felmérési adatok.",
  "legalS9P2": "Az 53. cikk megsértése 500 000–5 000 000 új tajvani dollár bírsággal jár (110. cikk). A tilalmi dátumokat az oldal beállításaiban rögzítjük, és frissítjük, amikor a Központi Választási Bizottság bejelenti a választás időpontját. A következő tervezett választás a Kínai Köztársaság elnök- és parlamenti választása 2028 januárjában (a szavazás pontos dátumát a Bizottság jelenti be).",
},
"sv": {
  "blackoutNote": "Betyg pausade under valförbudet.",
  "blackoutBanner": "Enligt artikel 53 i vallagen och lagen om återkallelse är det förbjudet att publicera opinionsundersökningsdata under de 10 dagarna före röstningen fram till dess slut. Under denna period döljer webbplatsen automatiskt de aggregerade betygen för denna politiker (positiv andel, poäng, betyg och rankningar). Enskilda inlägg förblir synliga.",
  "legalS9Title": "Valförbud i Taiwan (Republiken Kina)",
  "legalS9P1": "Betygen på denna webbplats är användarbetyg — en rankning av den allmänna opinionen. De är inte en opinionsundersökning och presenteras aldrig som en sådan. Enligt artikel 53 i Republiken Kinas vallag och lag om återkallelse får ingen publicera, rapportera, sprida, kommentera eller citera opinionsundersökningsdata under de 10 dagarna före röstningen fram till dess slut. Den centrala valkommissionen betraktar aggregerad allmän opinion som opinionsundersökningsdata; under förbudet döljer webbplatsen därför automatiskt de aggregerade betygen — positiv andel, poäng, betyg och rankningar — för politiker i Republiken Kina (Taiwan). Enskilda användarinlägg förblir synliga: det är personliga åsikter, inte aggregerade opinionsundersökningsdata.",
  "legalS9P2": "Brott mot artikel 53 bestraffas med böter på 500 000 till 5 000 000 nya taiwanesiska dollar (artikel 110). Förbudsdaten ställs in i webbplatsens konfiguration och uppdateras när den centrala valkommissionen tillkännager ett valdatum. Nästa planerade val är Republiken Kinas president- och parlamentsval i januari 2028 (exakt röstningsdatum meddelas av kommissionen).",
},
"no": {
  "blackoutNote": "Vurderinger er pauset under valgforbudet.",
  "blackoutBanner": "I henhold til artikkel 53 i valg- og tilbakekallingsloven er det forbudt å publisere meningsmålingsdata i de 10 dagene før avstemningen og frem til den avsluttes. I denne perioden skjuler nettstedet automatisk de aggregerte vurderingene for denne politikeren (positiv andel, poeng, karakterer og rangeringer). Individuelle innlegg forblir synlige.",
  "legalS9Title": "Valgforbud i Taiwan (Republikken Kina)",
  "legalS9P1": "Vurderingene på dette nettstedet er brukervurderinger — en rangering av opinionen. De er ikke en meningsmåling og presenteres aldri som det. I henhold til artikkel 53 i Republikken Kinas valg- og tilbakekallingslov kan ingen publisere, rapportere, spre, kommentere eller sitere meningsmålingsdata i de 10 dagene før avstemningen og frem til den avsluttes. Den sentrale valgkommisjonen anser aggregert opinion som meningsmålingsdata; under forbudet skjuler nettstedet derfor automatisk de aggregerte vurderingene — positiv andel, poeng, karakterer og rangeringer — for politikere i Republikken Kina (Taiwan). Individuelle brukerinnlegg forblir synlige: det er personlige meninger, ikke aggregerte meningsmålingsdata.",
  "legalS9P2": "Brudd på artikkel 53 straffes med bot på 500 000 til 5 000 000 nye taiwanske dollar (artikkel 110). Forbudsdatoene settes i nettstedets konfigurasjon og oppdateres når den sentrale valgkommisjonen kunngjør en valgdato. Neste planlagte valg er Republikken Kinas president- og parlamentsvalg i januar 2028 (nøyaktig stemmedato kunngjøres av kommisjonen).",
},
"da": {
  "blackoutNote": "Bedømmelser sat på pause under valgforbuddet.",
  "blackoutBanner": "I henhold til artikel 53 i valg- og tilbagekaldelsesloven er det forbudt at offentliggøre meningsmålingsdata i de 10 dage før afstemningen og indtil den afsluttes. I denne periode skjuler webstedet automatisk de aggregerede bedømmelser af denne politiker (positiv andel, point, karakterer og ranglister). Individuelle opslag forbliver synlige.",
  "legalS9Title": "Valgforbud i Taiwan (Republikken Kina)",
  "legalS9P1": "Bedømmelserne på dette websted er brugerbedømmelser — en rangliste over den offentlige mening. De er ikke en meningsmåling og præsenteres aldrig som sådan. I henhold til artikel 53 i Republikken Kinas valg- og tilbagekaldelseslov må ingen offentliggøre, rapportere, sprede, kommentere eller citere meningsmålingsdata i de 10 dage før afstemningen og indtil den afsluttes. Den centrale valgkommission anser aggregeret offentlig mening for meningsmålingsdata; under forbuddet skjuler webstedet derfor automatisk de aggregerede bedømmelser — positiv andel, point, karakterer og ranglister — for politikere i Republikken Kina (Taiwan). Individuelle brugeropslag forbliver synlige: det er personlige meninger, ikke aggregerede meningsmålingsdata.",
  "legalS9P2": "Overtrædelse af artikel 53 straffes med bøde på 500.000 til 5.000.000 nye taiwanske dollar (artikel 110). Forbudsdatoerne indstilles i webstedets konfiguration og opdateres, når den centrale valgkommission meddeler en valgdato. Det næste planlagte valg er Republikken Kinas præsident- og parlamentsvalg i januar 2028 (den nøjagtige afstemningsdato meddeles af kommissionen).",
},
"fi": {
  "blackoutNote": "Arviot on keskeytetty vaalien julkaisukiellon ajaksi.",
  "blackoutBanner": "Vaalilain ja takaisinkutsulain 53 artiklan mukaan mielipidemittaustietojen julkaiseminen on kielletty 10 päivää ennen äänestystä äänestyksen päättymiseen asti. Tänä aikana sivusto piilottaa automaattisesti tämän poliitikon kootut arviot (positiivinen osuus, pisteet, arvosanat ja sijoitukset). Yksittäiset julkaisut pysyvät näkyvissä.",
  "legalS9Title": "Taiwanin vaalien julkaisukielto (Kiinan tasavalta)",
  "legalS9P1": "Tämän sivuston arviot ovat käyttäjien arvioita — yleisen mielipiteen ranking. Ne eivät ole mielipidemittaus, eikä niitä koskaan esitetä sellaisena. Kiinan tasavallan vaalilain ja takaisinkutsulain 53 artiklan mukaan kukaan ei saa julkaista, raportoida, levittää, kommentoida tai lainata mielipidemittaustietoja 10 päivää ennen äänestystä äänestyksen päättymiseen asti. Keskusvaalilautakunta pitää koottua yleistä mielipidettä mielipidemittaustietona; kiellon aikana sivusto piilottaa automaattisesti kootut arviot — positiivinen osuus, pisteet, arvosanat ja sijoitukset — Kiinan tasavallan (Taiwanin) poliitikoilta. Käyttäjien yksittäiset julkaisut pysyvät näkyvissä: ne ovat henkilökohtaisia mielipiteitä, eivät koottua mielipidemittaustietoa.",
  "legalS9P2": "53 artiklan rikkomisesta seuraa 500 000–5 000 000 uuden Taiwanin dollarin sakko (110 artikla). Kiellon päivämäärät asetetaan sivuston asetuksissa ja päivitetään, kun keskusvaalilautakunta ilmoittaa vaalipäivän. Seuraavat suunnitellut vaalit ovat Kiinan tasavallan presidentin- ja parlamenttivaalit tammikuussa 2028 (tarkka äänestyspäivä ilmoitetaan lautakunnan toimesta).",
},
"bn": {
  "blackoutNote": "নির্বাচনী নিষেধাজ্ঞার সময় রেটিং সাময়িকভাবে বন্ধ।",
  "blackoutBanner": "নির্বাচন ও প্রত্যাহার আইনের ৫৩ ধারা অনুযায়ী, ভোটের ১০ দিন আগে থেকে ভোট শেষ হওয়া পর্যন্ত জরিপের তথ্য প্রকাশ করা নিষিদ্ধ। এই সময়ে এই সাইটটি এই রাজনীতিবিদের সমষ্টিগত রেটিং (ইতিবাচক শতাংশ, স্কোর, গ্রেড ও র‍্যাঙ্কিং) স্বয়ংক্রিয়ভাবে লুকিয়ে রাখে। ব্যক্তিগত পোস্টগুলি দৃশ্যমান থাকে।",
  "legalS9Title": "তাইওয়ান নির্বাচনী নিষেধাজ্ঞা (চীন প্রজাতন্ত্র)",
  "legalS9P1": "এই সাইটের রেটিং ব্যবহারকারীদের রেটিং — জনমতের র‍্যাঙ্কিং। এগুলি কোনো জরিপ নয় এবং কখনও জরিপ হিসেবে উপস্থাপন করা হয় না। চীন প্রজাতন্ত্রের নির্বাচন ও প্রত্যাহার আইনের ৫৩ ধারা অনুযায়ী, ভোটের ১০ দিন আগে থেকে ভোট শেষ হওয়া পর্যন্ত কেউ জরিপের তথ্য প্রকাশ, প্রতিবেদন, প্রচার, মন্তব্য বা উদ্ধৃত করতে পারে না। কেন্দ্রীয় নির্বাচন কমিশন সমষ্টিগত জনমতকে জরিপের তথ্য বলে মনে করে; তাই নিষেধাজ্ঞার সময় এই সাইটটি চীন প্রজাতন্ত্রের (তাইওয়ান) রাজনীতিবিদদের সমষ্টিগত রেটিং — ইতিবাচক শতাংশ, স্কোর, গ্রেড ও র‍্যাঙ্কিং — স্বয়ংক্রিয়ভাবে লুকিয়ে রাখে। ব্যবহারকারীদের ব্যক্তিগত পোস্টগুলি দৃশ্যমান থাকে: সেগুলি ব্যক্তিগত মতামত, সমষ্টিগত জরিপের তথ্য নয়।",
  "legalS9P2": "৫৩ ধারা লঙ্ঘন করলে NT$500,000 থেকে NT$5,000,000 পর্যন্ত জরিমানা হয় (১১০ ধারা)। নিষেধাজ্ঞার তারিখগুলি সাইটের কনফিগারেশনে নির্ধারণ করা হয় এবং কেন্দ্রীয় নির্বাচন কমিশন নির্বাচনের তারিখ ঘোষণা করলে আপডেট করা হয়। পরবর্তী নির্ধারিত নির্বাচন হলো ২০২৮ সালের জানুয়ারিতে চীন প্রজাতন্ত্রের রাষ্ট্রপতি ও আইনসভা নির্বাচন (ভোটের সঠিক তারিখ কমিশন ঘোষণা করবে)।",
},
"ur": {
  "blackoutNote": "انتخابی پابندی کی مدت کے دوران ریٹنگز عارضی طور پر بند ہیں۔",
  "blackoutBanner": "انتخابات اور واپسی کے قانون کی دفعہ 53 کے تحت، ووٹنگ سے 10 دن قبل سے ووٹنگ ختم ہونے تک سروے کا ڈیٹا شائع کرنا ممنوع ہے۔ اس مدت کے دوران یہ سائٹ اس سیاستدان کی مجموعی ریٹنگز (مثبت فیصد، اسکور، گریڈ اور رینکنگ) خودکار طور پر چھپا دیتی ہے۔ انفرادی پوسٹس نظر آتی رہتی ہیں۔",
  "legalS9Title": "تائیوان انتخابی پابندی (جمہوریہ چین)",
  "legalS9P1": "اس سائٹ کی ریٹنگز صارفین کی ریٹنگز ہیں — عوامی رائے کی درجہ بندی۔ یہ سروے نہیں ہیں اور کبھی سروے کے طور پر پیش نہیں کی جاتیں۔ جمہوریہ چین کے انتخابات اور واپسی کے قانون کی دفعہ 53 کے تحت، کوئی بھی ووٹنگ سے 10 دن قبل سے ووٹنگ ختم ہونے تک سروے کا ڈیٹا شائع، رپورٹ، پھیلا، تبصرہ یا حوالہ نہیں دے سکتا۔ مرکزی انتخابی کمیشن مجموعی عوامی رائے کو سروے کا ڈیٹا سمجھتا ہے؛ اس لیے پابندی کی مدت کے دوران یہ سائٹ جمہوریہ چین (تائیوان) کے سیاستدانوں کی مجموعی ریٹنگز — مثبت فیصد، اسکور، گریڈ اور رینکنگ — خودکار طور پر چھپا دیتی ہے۔ صارفین کی انفرادی پوسٹس نظر آتی رہتی ہیں: یہ ذاتی آراء ہیں، مجموعی سروے کا ڈیٹا نہیں۔",
  "legalS9P2": "دفعہ 53 کی خلاف ورزی پر NT$500,000 سے NT$5,000,000 تک جرمانہ عائد ہوتا ہے (دفعہ 110)۔ پابندی کی تاریخیں سائٹ کی ترتیب میں مقرر کی جاتی ہیں اور مرکزی انتخابی کمیشن کے انتخاب کی تاریخ کا اعلان کرنے پر اپ ڈیٹ کی جاتی ہیں۔ اگلا طے شدہ انتخاب جنوری 2028 میں جمہوریہ چین کا صدارتی اور قانون ساز انتخاب ہے (ووٹنگ کی درست تاریخ کمیشن اعلان کرے گا)۔",
},
"ms": {
  "blackoutNote": "Penarafan digantung buat sementara semasa tempoh larangan pilihan raya.",
  "blackoutBanner": "Di bawah Perkara 53 Akta Pilihan Raya dan Pemecatan, adalah dilarang menerbitkan data tinjauan dalam tempoh 10 hari sebelum pengundian sehingga pengundian tamat. Dalam tempoh ini, laman ini menyembunyikan secara automatik penarafan agregat ahli politik ini (peratusan positif, skor, gred dan kedudukan). Catatan individu kekal kelihatan.",
  "legalS9Title": "Larangan pilihan raya Taiwan (Republik China)",
  "legalS9P1": "Penarafan di laman ini ialah penarafan pengguna — papan kedudukan pendapat awam. Ia bukan tinjauan dan tidak pernah dibentangkan sebagai tinjauan. Di bawah Perkara 53 Akta Pilihan Raya dan Pemecatan Republik China, tiada siapa boleh menerbitkan, melaporkan, menyebarkan, mengulas atau memetik data tinjauan dalam tempoh 10 hari sebelum pengundian sehingga pengundian tamat. Suruhanjaya Pilihan Raya Pusat menganggap pendapat awam agregat sebagai data tinjauan; oleh itu semasa larangan, laman ini menyembunyikan secara automatik penarafan agregat — peratusan positif, skor, gred dan kedudukan — ahli politik Republik China (Taiwan). Catatan individu pengguna kekal kelihatan: ia adalah pendapat peribadi, bukan data tinjauan agregat.",
  "legalS9P2": "Pelanggaran Perkara 53 dikenakan denda NT$500,000 hingga NT$5,000,000 (Perkara 110). Tarikh larangan ditetapkan dalam konfigurasi laman dan dikemas kini apabila Suruhanjaya Pilihan Raya Pusat mengumumkan tarikh pilihan raya. Pilihan raya seterusnya yang dijadualkan ialah pilihan raya presiden dan perundangan Republik China pada Januari 2028 (tarikh pengundian yang tepat akan diumumkan oleh Suruhanjaya).",
},
"mn": {
  "blackoutNote": "Сонгуулийн хоригийн хугацаанд үнэлгээг түр зогсоосон.",
  "blackoutBanner": "Сонгууль болон эгүүлэн татах тухай хуулийн 53 дугаар зүйлийн дагуу санал хураалтаас 10 хоногийн өмнөөс санал хураалт дуусах хүртэл судалгааны мэдээлэл нийтлэхийг хориглоно. Энэ хугацаанд энэ сайт энэ улс төрчийн нэгдсэн үнэлгээг (эерэг хувь, оноо, зэрэг, эрэмбэ) автоматаар нууна. Хувь хүний нийтлэлүүд харагдах хэвээр байна.",
  "legalS9Title": "Тайваний сонгуулийн хориг (Бүгд Найрамдах Хятад Улс)",
  "legalS9P1": "Энэ сайтын үнэлгээ нь хэрэглэгчдийн үнэлгээ — олон нийтийн санаа бодлын эрэмбэ юм. Эдгээр нь судалгаа биш бөгөөд хэзээ ч судалгаа гэж танилцуулагддаггүй. Бүгд Найрамдах Хятад Улсын сонгууль болон эгүүлэн татах тухай хуулийн 53 дугаар зүйлийн дагуу хэн ч санал хураалтаас 10 хоногийн өмнөөс санал хураалт дуусах хүртэл судалгааны мэдээлэл нийтлэх, мэдээлэх, түгээх, тайлбарлах, эшлэх эрхгүй. Сонгуулийн төв хороо нэгдсэн олон нийтийн санаа бодлыг судалгааны мэдээлэл гэж үздэг тул хоригийн хугацаанд энэ сайт Бүгд Найрамдах Хятад Улс (Тайвань)-ын улс төрчдийн нэгдсэн үнэлгээг — эерэг хувь, оноо, зэрэг, эрэмбэ — автоматаар нууна. Хэрэглэгчдийн хувь хүний нийтлэлүүд харагдах хэвээр байна: эдгээр нь хувийн санал бодол бөгөөд нэгдсэн судалгааны мэдээлэл биш юм.",
  "legalS9P2": "53 дугаар зүйлийг зөрчсөн тохиолдолд 500,000–5,000,000 шинэ Тайвань долларын торгууль ногдуулна (110 дугаар зүйл). Хоригийн огноог сайтын тохиргоонд тогтоож, Сонгуулийн төв хороо сонгуулийн огноог зарлахад шинэчилнэ. Дараагийн товлогдсон сонгууль нь 2028 оны 1-р сард болох Бүгд Найрамдах Хятад Улсын ерөнхийлөгч болон хууль тогтоох сонгууль юм (санал хураалтын яг огноог Хороо зарлах болно).",
},
}

KEYS = ["blackoutNote", "blackoutBanner", "legalS9Title", "legalS9P1", "legalS9P2"]

# A block header looks like `  en: {`, `  "zh-CN": {`, `  es: {` inside OVERRIDES,
# or the STRINGS const before them.
BLOCK_RE = re.compile(r'^  (?:"([^"]+)"|([A-Za-z-]+)): \{$')
ANCHOR_RE = re.compile(r'^(\s*)legalS8P2: ".*",\s*$')


def main():
    with open(PATH, encoding="utf-8") as f:
        lines = f.read().split("\n")

    # Sanity: no key may already exist (idempotency guard).
    for k in KEYS:
        hits = [i for i, ln in enumerate(lines) if re.match(rf'^  {k}: ', ln)]
        if hits:
            print(f"ABORT: key {k} already exists at lines {[h + 1 for h in hits]}")
            sys.exit(1)

    anchors = [i for i, ln in enumerate(lines) if ANCHOR_RE.match(ln)]
    if len(anchors) != 36:
        print(f"ABORT: expected 36 legalS8P2 anchors, found {len(anchors)}")
        sys.exit(1)

    # Determine the language of each anchor: nearest preceding block header.
    # The STRINGS block (before the first override header) is English.
    block_at = []  # (line_index, lang)
    for i, ln in enumerate(lines):
        m = BLOCK_RE.match(ln)
        if m:
            lang = m.group(1) or m.group(2)
            block_at.append((i, lang))
    # STRINGS starts before any override; treat lines before the first
    # override header as "en".
    def lang_of(idx):
        lang = "en"
        for bi, bl in block_at:
            if bi < idx:
                lang = bl
            else:
                break
        return lang

    out = []
    seen = []
    for i, ln in enumerate(lines):
        out.append(ln)
        m = ANCHOR_RE.match(ln) if i in anchors else None
        if m:
            lang = lang_of(i)
            if lang not in T:
                print(f"ABORT: no translations for language {lang} (line {i + 1})")
                sys.exit(1)
            seen.append(lang)
            indent = m.group(1)  # 2 spaces in STRINGS, 4 in overrides
            for k in KEYS:
                v = T[lang][k]
                if '"' in v or "\\" in v:
                    print(f"ABORT: value for {lang}.{k} contains a quote/backslash")
                    sys.exit(1)
                out.append(f'{indent}{k}: "{v}",')

    if seen != LANGS:
        print(f"ABORT: anchor languages {seen} != expected {LANGS}")
        sys.exit(1)

    with open(PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(out))
    print(f"OK: inserted 5 keys x 36 languages ({len(LANGS)} blocks, in order {LANGS[:3]}...{LANGS[-1]})")


if __name__ == "__main__":
    main()
