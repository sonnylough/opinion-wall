// Opinion Wall — Taiwan (zh-TW) Chinese names for foreign leaders.
// Mainland (zh-CN) and Taiwan use DIFFERENT transliterations for many
// foreign names — converting the mainland name to Traditional characters
// is not enough. E.g. Donald Trump is 唐纳德·特朗普 on the mainland
// but 唐納·川普 in Taiwan (Li, 2026-12-08). This map holds the Taiwan
// rendering, keyed by leader slug, ONLY where it differs from
// toTraditional(nameZh). Chinese leaders need no entry — their names
// are the same characters, and toTraditional handles them.
// Sources, in order of preference:
//   1. Wikidata labels.zh-tw for the leader's item.
//   2. zh.wikipedia article title rendered with ?variant=zh-tw
//      (the conversion system carries the Taiwan transliteration for
//      famous figures, e.g. 班雅明·納坦雅胡 for Netanyahu).
//   3. Taiwan official/media usage (ROC MOFA / Presidential Office /
//      CNA) for the handful of names Taiwan uses in a compact form
//      (e.g. 施凱爾 for Keir Starmer, 吳弭 for Michelle Wu).
// Two entries are reordered to the site's Western name order from a
// Hungarian-order source (viktor-orban, peter-magyar). One entry is
// constructed from a verified surname + character conversion of the
// given name (ralph-gonsalves). A few entries are the fuller formal
// name the Taiwan source uses (king-salman, haitham-bin-tariq,
// john-mahama, rafael-grossi, rodrigo-paz, teodoro-obiang,
// navin-ramgoolam). Populated 2026-12-08 from Wikidata (310 of 311
// non-Chinese leaders resolved; neville-trotman has no Wikidata item).
export const TW_NAMES: Record<string, string> = {

  "abdourahamane-tiani": "阿卜杜拉赫曼·查尼",
  "abdullah-ii": "阿布杜拉二世",
  "abiy-ahmed": "阿比·阿邁德",
  // Taiwan common name (variant title gives this as the full name)
  "adam-schiff": "謝安達",
  // Taiwan common name (variant title gives this as the full name)
  "ajay-banga": "彭安傑",
  "alassane-ouattara": "阿拉薩內·烏阿塔哈",
  "albin-kurti": "阿爾賓·庫提",
  "alexander-stubb": "亞歷山大·史塔布",
  "alexander-van-der-bellen": "亞歷山大·范德貝倫",
  "alexandria-ocasio-cortez": "亞歷山卓·歐加修-寇蒂茲",
  "ali-khamenei": "阿里·哈米尼",
  "amy-klobuchar": "艾米·克羅布查",
  "anthony-albanese": "安東尼·艾班尼斯",
  "antonio-costa": "安東尼奧·柯斯塔",
  "anura-kumara-dissanayake": "阿努拉·庫馬拉·迪桑納亞克",
  "anutin-charnvirakul": "阿努廷·參威拉恭",
  "anwar-ibrahim": "安華·依布拉欣",
  "asif-ali-zardari": "阿瑟夫·阿里·札達里",
  "benjamin-netanyahu": "班雅明·納坦雅胡",
  "bernardo-arevalo": "貝爾納多·阿雷巴洛",
  "bola-tinubu": "博拉·提努布",
  "brian-kemp": "布萊恩·坎普",
  // Taiwan common name (variant title gives this as the full name)
  "chris-minns": "柯民思",
  "christian-stocker": "克里斯蒂安·史托克",
  "christine-lagarde": "克莉絲蒂娜·拉加德",
  "christopher-luxon": "克里斯多福·盧克森",
  "claudia-sheinbaum": "克勞蒂亞·薛恩鮑姆",
  "cory-booker": "柯瑞·布克",
  "cyril-ramaphosa": "西里爾·拉瑪佛沙",
  "daniel-lurie": "丹尼爾·盧裡",
  "daniel-noboa": "丹尼爾·諾波亞",
  "david-adeang": "戴維·亞定",
  "denis-sassou-nguesso": "德尼·薩蘇-恩圭索",
  "dick-schoof": "迪克·史庫夫",
  "dickon-mitchell": "迪康·米切爾",
  "dina-boluarte": "迪娜·博魯阿特",
  "donald-trump": "唐納·川普",
  "donald-tusk": "唐納·圖斯克",
  "droupadi-murmu": "德拉帕迪·慕爾穆",
  "duma-boko": "杜馬·波柯",
  "edirama": "艾迪·拉馬",
  "edmundo-gonzalez": "艾蒙度·龔薩雷斯",
  "elizabeth-warren": "伊莉莎白·華倫",
  "emmanuel-macron": "艾曼紐·馬克宏",
  "emmerson-mnangagwa": "艾默森·姆南加瓦",
  // Taiwan common name (variant title gives this as the full name)
  "feleti-teo": "戴斐立",
  "felix-tshisekedi": "菲利克斯·齊塞克迪",
  "ferdinand-marcos-jr": "小斐迪南·馬可仕",
  "frank-walter-steinmeier": "法蘭克-華特·史坦麥爾",
  // variant title (zh-tw label said 弗雷德里希·麥茲)
  "friedrich-merz": "弗里德里希·梅爾茨",
  // variant title (zh-tw label said 加布列·博里奇)
  "gabriel-boric": "加布列·柏瑞克",
  "gavin-newsom": "葛文·紐森",
  "gianni-infantino": "詹尼·英凡提諾",
  "gibran-rakabuming": "吉伯朗·拉卡布明·拉卡",
  "giorgia-meloni": "喬治亞·梅洛尼",
  "glenn-youngkin": "格倫·楊京",
  "gordana-siljanovska-davkova": "戈爾達娜·席楊諾夫斯卡-達夫科娃",
  "greg-abbott": "葛雷格·艾伯特",
  // Taiwan common name (variant title gives this as the full name)
  "gretchen-whitmer": "魏美桂",
  "gustavo-petro": "古斯塔沃·裴卓",
  // variant title is the fuller formal name
  "haitham-bin-tariq": "海賽姆·本·塔里克·阿勒賽義德",
  "hakeem-jeffries": "哈基姆·傑福瑞斯",
  "hassanal-bolkiah": "哈山納·包奇亞",
  "hristijan-mickoski": "赫里斯蒂揚·米可斯基",
  // variant title; zh-tw label said 易卜拉欣·卓爾
  "ibrahim-traore": "伊布拉欣·卓爾",
  "ilham-aliyev": "伊爾哈姆·阿利耶夫",
  "ilhan-omar": "伊爾汗·歐瑪",
  "iliana-iotova": "伊莉亞娜·約托娃",
  "isaac-herzog": "伊薩克·赫佐格",
  "isaias-afwerki": "伊薩亞斯·阿夫瓦基",
  "ismael-omar-gueller": "伊斯梅爾·奧馬爾·蓋雷",
  "j-b-pritzker": "J·B·普立茲克",
  "jakov-milatovic": "亞科夫·米拉托維奇",
  "james-marape": "詹姆士·馬拉佩",
  "jared-polis": "賈雷德·波利斯",
  "jaroslaw-kaczynski": "雅羅斯瓦夫·卡辛斯基",
  "javier-milei": "哈維爾·米雷伊",
  "jd-vance": "J·D·范斯",
  "jeremiah-manele": "傑里邁亞·馬內列",
  "joao-lourenco": "若昂·羅倫佐",
  // variant title is the fuller formal name
  "john-mahama": "約翰·德拉馬尼·馬哈馬",
  "jonas-gahr-store": "約納斯·加爾·史托爾",
  "jose-antonio-kast": "荷西·安東尼奧·卡斯特",
  "jose-maria-neves": "若澤·馬里亞·內維斯",
  "jose-ramos-horta": "若澤·拉莫斯-奧爾塔",
  "joseph-boakai": "約瑟夫·波阿凱",
  "josh-shapiro": "喬許·夏皮羅",
  "julius-maada-bio": "朱利葉斯·馬達·比歐",
  "kaja-kallas": "卡雅·卡拉斯",
  "kassym-jomart-tokayev": "卡瑟姆若馬爾特·托卡葉夫",
  "kathy-hochul": "凱西·侯可",
  // Taiwan common name (ROC MOFA/CNA); zh-tw label + variant title both give 施凱爾
  "keir-starmer": "施凱爾",
  // fuller formal name incl. 阿紹德 (Al Saud)
  "king-salman": "沙爾曼·賓·阿卜杜勒-阿齊茲·阿紹德",
  "kirsty-coventry": "柯絲蒂·柯芬特里",
  // variant title (zh-tw label said 克里斯塔利娜·格奥尔基耶娃)
  "kristalina-georgieva": "克里斯塔利娜·喬治艾娃",
  "kristi-noem": "克麗絲蒂·諾姆",
  "lindsey-graham": "林賽·葛蘭姆",
  "lisa-murkowski": "麗莎·穆考斯基",
  "luc-frieden": "呂克·佛利登",
  "luis-abinader": "路易斯·阿比納代",
  "luis-montenegro": "路易斯·蒙特內哥羅",
  "luiz-inacio-lula-da-silva": "路易斯·伊納西奧·魯拉·達席爾瓦",
  "mahamat-deby": "穆罕默德·德比",
  "mamady-doumbouya": "馬馬迪·頓波雅",
  // variant title (zh-tw label said 馬克羅·魯比奧)
  "marco-rubio": "馬可·盧比歐",
  "maros-sefcovic": "馬羅什·塞夫喬維奇",
  "marsha-blackburn": "瑪莎·布蕾波恩",
  "masoud-pezeshkian": "馬蘇德·裴澤斯基安",
  "mette-frederiksen": "梅特·佛瑞德里克森",
  "mia-mottley": "米婭·莫特里",
  "michael-randrianirina": "米夏埃爾·蘭德里亞尼里納",
  // Taiwan common name (variant title gives this as the full name)
  "michelle-wu": "吳弭",
  // variant title (zh-tw label said 麥可·強生)
  "mike-johnson": "麥克·強生",
  "mikheil-kavelashvili": "米哈伊爾·卡維拉什維利",
  "min-aung-hlaing": "敏昂來",
  "mitch-mcconnell": "米奇·麥康諾",
  "mohamed-muizzu": "穆罕默德·穆伊茲",
  "mohammed-bin-salman": "穆罕默德·賓·沙爾曼",
  "muriel-bowser": "繆麗爾·鮑賽",
  "nasry-asfura": "納斯里·阿斯夫拉",
  // variant title is the fuller formal name
  "navin-ramgoolam": "納文錢德拉·拉姆古蘭",
  "nayib-bukele": "納伊布·布格磊",
  "ngozi-okonjo-iweala": "恩戈齊·奧孔約-伊衞拉",
  "nicolas-maduro": "尼可拉斯·馬杜洛",
  "nikusor-dan": "尼庫紹爾·達恩",
  "patrice-talon": "派崔斯·塔羅",
  "paul-kagame": "保羅·卡加米",
  "pedro-sanchez": "佩德羅·桑傑士",
  // reordered from Hungarian-order variant title 馬格雅·彼得
  "peter-magyar": "彼得·馬格雅",
  "peter-pellegrini": "彼得·佩拉格利尼",
  "petteri-orpo": "彼得利·歐爾波",
  "philip-j-pierre": "菲利普·皮耶",
  "prabowo-subianto": "普拉伯沃·蘇比安托",
  // variant title is the fuller formal name
  "rafael-grossi": "拉斐爾·馬里亞諾·格羅西",
  "rafal-trzaskowski": "拉法·佐薩斯科斯基",
  // constructed: toTraditional(拉尔夫)=拉爾夫 + verified zh-tw surname 龔薩福 (ROC Presidential Office usage)
  "ralph-gonsalves": "拉爾夫·龔薩福",
  "recep-tayyip-erdogan": "雷傑普·塔伊普·艾爾段",
  "rick-scott": "瑞克·史考特",
  "robert-fico": "羅伯特·費佐",
  "robert-kennedy-jr": "小羅勃·甘迺迪",
  "roberta-metsola": "蘿伯塔·梅特索拉",
  // variant title is the fuller formal name
  "rodrigo-paz": "羅德里哥·巴斯·佩雷拉",
  "ron-desantis": "隆恩·迪尚特",
  "rosen-zhelyazkov": "羅森·札里耶茲克夫",
  "santiago-pena": "聖地牙哥·潘尼亞",
  "sara-duterte": "莎拉·杜特蒂",
  // variant title (zh-tw label said 史考特·班森特)
  "scott-bessent": "史考特·貝森特",
  "sebastian-coe": "塞巴斯蒂安·柯伊",
  "serdar-berdimuhamedow": "謝爾達爾·別迪穆罕默多夫",
  "sergio-mattarella": "塞爾焦·馬達雷拉",
  "shavkat-mirziyoyev": "肖開提·米爾則亞耶夫",
  "shehbaz-sharif": "夏巴茲·夏立夫",
  "sitiveni-rabuka": "西蒂韋尼·蘭布卡",
  "spencer-cox": "史賓賽·考克斯",
  "sussan-ley": "蘇珊·李伊",
  "tamim-bin-hamad": "塔米姆·本·哈邁德·阿勒薩尼",
  "tammy-duckworth": "塔米·達克沃絲",
  "taneti-maamau": "塔內希·馬茂",
  "tate-reeves": "泰特·李維茲",
  // variant title is the fuller formal name
  "teodoro-obiang": "特奧多羅·奧比昂·恩格瑪·姆巴索戈",
  "tim-walz": "提姆·華茲",
  "tom-cotton": "湯姆·柯頓",
  "ulf-kristersson": "烏爾夫·克里斯特森",
  "ursula-von-der-leyen": "烏蘇拉·范德賴恩",
  "valdis-dombrovskis": "瓦爾季斯·杜姆布羅夫斯基斯",
  // reordered from Hungarian-order zh-tw label 奧班·維克多
  "viktor-orban": "維克多·奧班",
  "vjosa-osmani": "維約薩·歐斯曼妮",
  "vladimir-putin": "弗拉迪米爾·普丁",
  "volodymyr-zelenskyy": "弗拉迪米爾·澤倫斯基",
  "wavel-ramkalawan": "瓦韋爾·拉姆卡拉旺",
  "william-ruto": "威廉·魯托",
  "xiomara-castro": "秀瑪拉·卡蕬楚",
  "yoweri-museveni": "約韋里·穆塞韋尼",
  "zohran-mamdani": "卓蘭·曼達尼",
};
