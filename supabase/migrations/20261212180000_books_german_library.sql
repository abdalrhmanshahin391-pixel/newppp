-- Library: a German shelf of 20 graded readers (A1 to B1), for learners of German.
--
-- Every text was written for Uzywa: short original stories, and retellings in simple German of
-- old tales and public-domain classics (Grimm, old German legends, Aesop and Lessing, Kafka's
-- «Die Verwandlung», Goethe's «Faust»). The PDFs and covers are files of the site itself
-- (public/starter-books/<slug>.pdf and public/book-covers/<slug>.webp), so a book opens from
-- «اقرأ» straight away: nothing to upload.
--
-- Apply after the site with those files is live, or the books show with no cover and no file.
-- Safe to run again: a book that is already there (same import key, or the same title and author)
-- is left as it is, and a category is reused when its Arabic or English name exists (only
-- «قصص سهلة / Easy Readers» is new). Needs the library updates (status, import key) from before.
-- Nothing runs on a timer.

do $german$
declare
  v_cats  jsonb := $json$[
  {
    "key": "easy",
    "name_ar": "قصص سهلة",
    "name_en": "Easy Readers",
    "color": "green",
    "icon": "book"
  },
  {
    "key": "classics",
    "name_ar": "روايات كلاسيكية",
    "name_en": "Classic Novels",
    "color": "rose",
    "icon": "heart"
  },
  {
    "key": "mystery",
    "name_ar": "غموض وتحقيق",
    "name_en": "Mystery & Detective",
    "color": "teal",
    "icon": "search"
  },
  {
    "key": "gothic",
    "name_ar": "رعب وقوطي",
    "name_en": "Gothic & Horror",
    "color": "violet",
    "icon": "feather"
  },
  {
    "key": "adventure",
    "name_ar": "مغامرات وخيال علمي",
    "name_en": "Adventure & Sci-Fi",
    "color": "amber",
    "icon": "rocket"
  },
  {
    "key": "fantasy",
    "name_ar": "خيال وحكايات",
    "name_en": "Fantasy & Fairy Tales",
    "color": "sky",
    "icon": "globe"
  },
  {
    "key": "wisdom",
    "name_ar": "حكمة واستراتيجية",
    "name_en": "Wisdom & Strategy",
    "color": "indigo",
    "icon": "brain"
  }
]$json$::jsonb;
  v_books jsonb := $json$[
  {
    "slug": "de-mein-neues-leben-in-berlin",
    "title": "Mein neues Leben in Berlin",
    "alt_title": "حياتي الجديدة في برلين",
    "author": "Uzywa",
    "year": 2026,
    "pages": 8,
    "level": "A1",
    "category": "easy",
    "description": "عمر شب من عمّان، عمره عشرين سنة، بيسافر لبرلين عشان يدرس علوم الحاسوب. بنعيش معه أول أيامه: الشقة الصغيرة والجارة اللطيفة وكلبها، أول مرة بيضيع بالمترو، الجامعة والمطعم الجامعي، والحنين للأهل. وبالآخر بيطبخ مقلوبة لأصحابه الجداد وبيحس إنه بالبيت. جمل قصيرة وكلمات الحياة اليومية، مثالي كأول كتاب ألماني.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/de-mein-neues-leben-in-berlin.webp",
    "file_path": "/starter-books/de-mein-neues-leben-in-berlin.pdf"
  },
  {
    "slug": "de-die-katze-von-frau-weber",
    "title": "Die Katze von Frau Weber",
    "alt_title": "قطة السيدة فيبر",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "قطة السيدة فيبر، ميمي البيضاء أم الأذن السودا، اختفت فجأة الصبح. جارها يوناس، ولد عمره ١٢ سنة وبيعتبر حاله محقق، بيقرر يساعدها: آثار أقدام بالحديقة، سؤال الخباز، وبحث بالحديقة العامة لحد ما يلاقوها فوق شجرة عالية. قصة تحقيق لطيفة ومضحكة، فيها أسئلة وأجوبة كثير وكلمات البيت والشارع.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/de-die-katze-von-frau-weber.webp",
    "file_path": "/starter-books/de-die-katze-von-frau-weber.pdf"
  },
  {
    "slug": "de-das-cafe-an-der-ecke",
    "title": "Das Café an der Ecke",
    "alt_title": "المقهى على الزاوية",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "سارة طالبة فنون بهامبورغ، بتشتغل بمقهى صغير اسمه «كافيه زونه». كل يوم الساعة تسعة بيجي نفس الزبون: شب بنظارة، بيطلب قهوة بحليب بدون سكر، وبيقرأ كتاب ساعتين وما بيحكي مع حدا. يوم من الأيام سارة بتشوف عنوان الكتاب، وبتبلش قصة صغيرة عن الفن والصداقة والحب. لغة سهلة وحوارات من الحياة اليومية: الطلب بالمقهى، الأسعار، الأذواق.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/de-das-cafe-an-der-ecke.webp",
    "file_path": "/starter-books/de-das-cafe-an-der-ecke.pdf"
  },
  {
    "slug": "de-ein-wochenende-in-muenchen",
    "title": "Ein Wochenende in München",
    "alt_title": "عطلة نهاية أسبوع في ميونخ",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "آنا وأخوها ماكس (اللي دايماً جوعان) بيسافروا بالقطار لميونخ عشان عيد ميلاد عمتهم غابي الخمسين. بنمشي معهم بالمدينة: ساحة ماريين وساعتها الراقصة، سوق فيكتواليين، الحديقة الإنجليزية والناس اللي بتركب الأمواج بالنهر. وبالآخر لازم يلاقوا هدية مناسبة بثلاثين يورو بس. كتاب خفيف عن السفر والمدينة والعيلة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/de-ein-wochenende-in-muenchen.webp",
    "file_path": "/starter-books/de-ein-wochenende-in-muenchen.pdf"
  },
  {
    "slug": "de-der-verlorene-schluessel",
    "title": "Der verlorene Schlüssel",
    "alt_title": "المفتاح الضائع",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A1",
    "category": "easy",
    "description": "بيتر موظف بنك مرتب جداً، كل يوم بيحط مفتاحه بنفس الصحن الأزرق جنب الباب. بس اليوم الصحن فاضي، وعنده اجتماع مهم الساعة عشرة. بيدوّر بكل زاوية بالبيت وبيرجع يتذكر شو عمل امبارح ساعة بساعة، لحد ما يكتشف الحرامي، وما حدا كان متوقعه. قصة مضحكة وقصيرة، فيها الساعات وأيام الأسبوع والماضي البسيط.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A1.",
    "cover_path": "/book-covers/de-der-verlorene-schluessel.webp",
    "file_path": "/starter-books/de-der-verlorene-schluessel.pdf"
  },
  {
    "slug": "de-briefe-aus-wien",
    "title": "Briefe aus Wien",
    "alt_title": "رسائل من فيينا",
    "author": "Uzywa",
    "year": 2026,
    "pages": 9,
    "level": "A2",
    "category": "easy",
    "description": "ليلى من إربد بتروح تدرس طب بفيينا، وبتكتب رسائل لأهلها. من رسالة لرسالة بنشوف المدينة بعيونها: غرفة السكن وشجرة الكستناء، المقاهي الفييناوية، أول امتحان، الشتا وأسواق الميلاد. وبنفس الوقت بتبلش بهدوء قصة حب مع فيلكس، طالب موسيقى بيعزف بيانو، لحد ما بيوصل رد الأب. رواية قصيرة على شكل رسائل، مثالية لتعلم كتابة الرسائل والماضي التام.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/de-briefe-aus-wien.webp",
    "file_path": "/starter-books/de-briefe-aus-wien.pdf"
  },
  {
    "slug": "de-rotkaeppchen-und-andere-maerchen",
    "title": "Rotkäppchen und andere Märchen",
    "alt_title": "ليلى والذئب وحكايات أخرى",
    "author": "nach den Brüdern Grimm",
    "year": 1812,
    "pages": 14,
    "level": "A2",
    "category": "fantasy",
    "description": "خمس حكايات من أشهر حكايات الأخوين غريم، معادة الصياغة بألماني سهل: ليلى والذئب (رُتكَبشن)، هانزل وغريتل وبيت الحلوى، موسيقيو مدينة بريمن الأربعة، الأمير الضفدع، ورُمبلشتيلتسشن. حكايات بتعرفها، فبتقدر تركز على اللغة وتتعلم صيغة الماضي اللي بتنحكى فيها الحكايات (Präteritum) والجمل الشهيرة اللي بيحفظها كل طفل ألماني.\n\nالنسخة: الحكايات الأصلية ملك عام (1812–1857)، وهاي إعادة صياغة جديدة مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/de-rotkaeppchen-und-andere-maerchen.webp",
    "file_path": "/starter-books/de-rotkaeppchen-und-andere-maerchen.pdf"
  },
  {
    "slug": "de-schneewittchen-und-andere-maerchen",
    "title": "Schneewittchen und andere Märchen",
    "alt_title": "بياض الثلج وحكايات أخرى",
    "author": "nach den Brüdern Grimm",
    "year": 1812,
    "pages": 13,
    "level": "A2",
    "category": "fantasy",
    "description": "المجموعة الثانية من حكايات الأخوين غريم بألماني سهل: بياض الثلج والأقزام السبعة و«يا مرآتي يا مرآتي»، سندريلا (أشنبوتل) بنسختها الألمانية الأصلية، فراو هوله اللي بتنفض الريش فبينزل الثلج، والذئب والجديان السبعة. حكايات عن الغيرة والصبر والشغل والشطارة، بلغة الحكايات الكلاسيكية وكلماتها.\n\nالنسخة: الحكايات الأصلية ملك عام (1812–1857)، وهاي إعادة صياغة جديدة مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/de-schneewittchen-und-andere-maerchen.webp",
    "file_path": "/starter-books/de-schneewittchen-und-andere-maerchen.pdf"
  },
  {
    "slug": "de-das-geheimnis-im-zug",
    "title": "Das Geheimnis im Zug",
    "alt_title": "السر في القطار",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "mystery",
    "description": "قطار سريع من هامبورغ لميونخ. الصحفية كلارا قاعدة بعربة رقم ٧، وقبالها رجل كبير بقبعة رمادية ماسك شنطته بإيديه الثنتين. بمحطة هانوفر بيطلب منها تنتبه عالشنطة دقيقة، وما بيرجع. شو جوا الشنطة؟ مين هي «هانا»؟ ووين اختفى الرجل؟ لغز صغير بيتحل عربة عربة، ونهايته أدفى من المتوقع.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/de-das-geheimnis-im-zug.webp",
    "file_path": "/starter-books/de-das-geheimnis-im-zug.pdf"
  },
  {
    "slug": "de-lara-und-der-drache",
    "title": "Lara und der Drache",
    "alt_title": "لارا والتنين",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "fantasy",
    "description": "بقرية صغيرة بالجبال الناس خايفة: في تنين عايش على «جبل النار» وكل ليلة بتختفي خواريف. الكل بدهم يقتلوه، إلا لارا، بنت الحداد اللي عمرها ١١ سنة وبتحب الكتب القديمة. لارا بتفكر: يمكن التنين عنده مشكلة؟ وبتطلع لحالها عالجبل. حكاية خيالية دافية عن الشجاعة والتعاطف، وإنه الوحش أحياناً بس بدّه حدا يسمعه.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/de-lara-und-der-drache.webp",
    "file_path": "/starter-books/de-lara-und-der-drache.pdf"
  },
  {
    "slug": "de-die-insel-im-nebel",
    "title": "Die Insel im Nebel",
    "alt_title": "الجزيرة في الضباب",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "adventure",
    "description": "بن وميا بيقضوا الصيف عند خالهم الصياد بجزيرة صغيرة ببحر الشمال. الخال بيحكيلهم أسطورة «جزيرة الضباب» اللي ما بتبين إلا بالضباب، وكنز القبطان رونغهولت. وبالعلية بيلاقوا خريطة قديمة مكتوب تحتها: «لما ييجي الضباب، اتبع صوت الجرس». مغامرة بحرية بقارب تجديف، فيها خطر وإشارات SOS وكنز مش متل ما توقعوا.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/de-die-insel-im-nebel.webp",
    "file_path": "/starter-books/de-die-insel-im-nebel.pdf"
  },
  {
    "slug": "de-der-roboter-der-traeumen-wollte",
    "title": "Der Roboter, der träumen wollte",
    "alt_title": "الروبوت الذي أراد أن يحلم",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "A2",
    "category": "adventure",
    "description": "سنة 2087، وكل عيلة عندها روبوت بيطبخ وبينظف. روبوت عيلة بيكر موديل قديم اسمه R-7، والبنت الصغيرة إيما بتسميه «رودي». كل ليلة بتقوله: «احلم أحلام حلوة!» وهو بيجاوب: «الروبوتات ما بتحلم». بس ليلة من الليالي رودي بيبلش يفكر بالبحر اللي عمره ما شافه، وبيصير يغلط بشغله. خيال علمي قصير وحنون عن الصداقة وشو يعني تكون إنسان.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني مبسّط بمستوى A2.",
    "cover_path": "/book-covers/de-der-roboter-der-traeumen-wollte.webp",
    "file_path": "/starter-books/de-der-roboter-der-traeumen-wollte.pdf"
  },
  {
    "slug": "de-fabeln-und-weisheiten",
    "title": "Fabeln und Weisheiten",
    "alt_title": "حكايات وحِكَم",
    "author": "nach Äsop und Lessing",
    "year": null,
    "pages": 13,
    "level": "A2",
    "category": "wisdom",
    "description": "سبع حكايات قديمة على لسان الحيوانات، من إيسوب لليسينغ: الثعلب والغراب، النملة والصرصار، الأسد والفأر، الأرنب والسلحفاة، الذئب واللقلق، فأر المدينة وفأر الريف، والحمار بجلد الأسد. كل حكاية قصيرة وبآخرها حكمة. وبآخر الكتاب أشهر الأمثال الألمانية مع شرح معناها، متل «Übung macht den Meister» و«Lügen haben kurze Beine».\n\nالنسخة: الحكايات الأصلية ملك عام، وهاي إعادة صياغة جديدة مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/de-fabeln-und-weisheiten.webp",
    "file_path": "/starter-books/de-fabeln-und-weisheiten.pdf"
  },
  {
    "slug": "de-das-haus-am-see",
    "title": "Das Haus am See",
    "alt_title": "البيت على البحيرة",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "B1",
    "category": "gothic",
    "description": "توماس، أستاذ تاريخ من شتوتغارت، بيورث بيت قديم على «البحيرة السودا» بجبال بافاريا من عمة جدّه اللي بالكاد بيعرفها. معه رسالة منها بثلاث طلبات غريبة: خلّي الساعة تشتغل، ما تفتح شباك عالبحيرة بالليل، وإذا سمعت موسيقى بالليل لا تخاف. أول ليلة الساعة ثلاثة، بيسمع بيانو. قصة أشباح رومانسية حزينة عن حب ضاع بالحرب وسر مخبّى بالقبو.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني بمستوى B1.",
    "cover_path": "/book-covers/de-das-haus-am-see.webp",
    "file_path": "/starter-books/de-das-haus-am-see.pdf"
  },
  {
    "slug": "de-nachts-im-schwarzwald",
    "title": "Nachts im Schwarzwald",
    "alt_title": "ليلة في الغابة السوداء",
    "author": "Uzywa",
    "year": 2026,
    "pages": 10,
    "level": "B1",
    "category": "gothic",
    "description": "سيارة المصوّرة صوفي بتخرب بالليل بنص الغابة السوداء، بلا تغطية. بين الأشجار في ضو: بيت فلاحين قديم، وعجوز لابسة الزي التقليدي بالقبعة أم الكرات الحمرا بتفتحلها الباب. جوا في نار ومي وخبز، وساعة وقواق عقاربها واقفة عالـ١٢. وصاحب البيت بيحكيلها حكاية عمرها مية سنة بالزبط. قصة رعب هادية وجميلة عن الذنب والرحمة، بأجواء الغابة الألمانية.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني بمستوى B1.",
    "cover_path": "/book-covers/de-nachts-im-schwarzwald.webp",
    "file_path": "/starter-books/de-nachts-im-schwarzwald.pdf"
  },
  {
    "slug": "de-mord-im-museum",
    "title": "Mord im Museum",
    "alt_title": "جريمة في المتحف",
    "author": "Uzywa",
    "year": 2026,
    "pages": 11,
    "level": "B1",
    "category": "mystery",
    "description": "مدير متحف الفنون بدريسدن لاقوه ميت الصبح بالقاعة ١٢، قدام أغلى لوحة بالمجموعة: «المسافر في الضباب»، اللي قيمتها ١٢ مليون يورو. الإنذار ما اشتغل، وما في إشي ناقص. أربع أشخاص بس معهم مفتاح وكود. المفتشة يانا براندت ومساعدها الشاب بيحققوا، وبورشة الترميم بالقبو بيلاقوا مفاجأة. رواية بوليسية كلاسيكية بفصول قصيرة.\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني بمستوى B1.",
    "cover_path": "/book-covers/de-mord-im-museum.webp",
    "file_path": "/starter-books/de-mord-im-museum.pdf"
  },
  {
    "slug": "de-der-schatz-der-hanse",
    "title": "Der Schatz der Hanse",
    "alt_title": "كنز الهانزا",
    "author": "Uzywa",
    "year": 2026,
    "pages": 12,
    "level": "B1",
    "category": "adventure",
    "description": "بميناء لوبيك القديم، حفّارة بتطلع من الطين خشب سفينة تجارية عمرها ستمية سنة. عالمة الآثار هانا بيترسن بتلاقي فيها صندوق، وجواته دفتر حسابات لتاجر اختفى سنة 1363 مع ثروة عيلته، وآخر صفحة فيه لغز: «دوّر عند اللي بيعدّ الساعات، تحت الضربة الثالثة». مغامرة تاريخية عن رابطة الهانزا وتجارها، وعن سؤال: لمين بيرجع الكنز؟ (بآخر الكتاب ملاحظة شو الحقيقي وشو المؤلَّف.)\n\nالنسخة: قصة مكتوبة خصيصاً لمكتبة يوزيوا، بألماني بمستوى B1.",
    "cover_path": "/book-covers/de-der-schatz-der-hanse.webp",
    "file_path": "/starter-books/de-der-schatz-der-hanse.pdf"
  },
  {
    "slug": "de-der-rattenfaenger-von-hameln-und-andere-sagen",
    "title": "Der Rattenfänger von Hameln und andere Sagen",
    "alt_title": "زمّار هاملن وأساطير أخرى",
    "author": "nach alten deutschen Sagen",
    "year": null,
    "pages": 10,
    "level": "B1",
    "category": "fantasy",
    "description": "أربع من أشهر الحكايات الشعبية الألمانية: زمّار هاملن اللي خلّص المدينة من الجرذان وما أخد أجرته، فرجع ياخد الأطفال؛ لوريلاي، الصبية اللي بتغني فوق الصخرة على نهر الراين وبتغرّق السفن؛ تيل أويلنشبيغل، المهرّج اللي بياخد كل كلمة بحرفها وبيضحك عالأغنيا والأساتذة؛ وأهل شيلدا اللي بنوا بلدية بلا شبابيك وحاولوا يعبّوا الشمس بأكياس. حكايات بيعرفها كل ألماني، وبتشرح أمثال وتعابير لسا بتنحكى لليوم.\n\nالنسخة: الأساطير الأصلية ملك عام، وهاي إعادة صياغة جديدة مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/de-der-rattenfaenger-von-hameln-und-andere-sagen.webp",
    "file_path": "/starter-books/de-der-rattenfaenger-von-hameln-und-andere-sagen.pdf"
  },
  {
    "slug": "de-die-verwandlung-nacherzaehlt",
    "title": "Die Verwandlung (nacherzählt)",
    "alt_title": "المسخ (نسخة مبسّطة)",
    "author": "nach Franz Kafka",
    "year": 1915,
    "pages": 14,
    "level": "B1",
    "category": "classics",
    "description": "«لما صحي غريغور سامسا الصبح من أحلام مزعجة، لقى حاله بتخته متحوّل لحشرة ضخمة.» أشهر قصة لفرانز كافكا (1915) وأشهر جملة افتتاحية بالأدب الألماني. غريغور موظف مبيعات بيصرف على عيلته كلها، وفجأة صار عبء عليهم. قصة غريبة ومؤلمة عن الشغل والعيلة والوحدة. هون معادة السرد بجمل أقصر وكلمات أسهل، بنفس الأحداث والشخصيات، كخطوة قبل ما تقرأ الأصل.\n\nالنسخة: نص كافكا الأصلي ملك عام، وهاي إعادة سرد مبسطة مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/de-die-verwandlung-nacherzaehlt.webp",
    "file_path": "/starter-books/de-die-verwandlung-nacherzaehlt.pdf"
  },
  {
    "slug": "de-faust-nacherzaehlt",
    "title": "Faust (nacherzählt)",
    "alt_title": "فاوست (نسخة مبسّطة)",
    "author": "nach Johann Wolfgang von Goethe",
    "year": 1808,
    "pages": 14,
    "level": "B1",
    "category": "classics",
    "description": "أهم عمل بالأدب الألماني: الدكتور فاوست درس كل العلوم وما زال حاسس إنه ما بيعرف إشي، فبيعقد صفقة مع الشيطان مفيستو، ودمّه هو التوقيع. بعدين بيتعرف على غريتشن، وبتبلش مأساة حب بتغيّر كل حياتهم. الجزء الأول من «فاوست» لغوته (1808) معاد سرده كقصة نثرية بألماني أسهل، مع أشهر الجمل الأصلية اللي بيحفظها الألمان لليوم، متل «Gretchenfrage» و«des Pudels Kern».\n\nالنسخة: نص غوته الأصلي ملك عام، وهاي إعادة سرد مبسطة مكتوبة لمكتبة يوزيوا.",
    "cover_path": "/book-covers/de-faust-nacherzaehlt.webp",
    "file_path": "/starter-books/de-faust-nacherzaehlt.pdf"
  }
]$json$::jsonb;
  c       jsonb;
  b       jsonb;
  v_ids   jsonb := '{}'::jsonb;
  v_id    uuid;
  v_sort  integer;
  v_key   text;
  v_added integer := 0;
  v_kept  integer := 0;
begin
  if to_regprocedure('public.book_key(text)') is null
     or not exists (
       select 1 from information_schema.columns
       where table_schema = 'public' and table_name = 'books' and column_name = 'import_key'
     ) then
    raise exception 'german_library_needs_library_updates'
      using hint = 'Apply the library database updates (status, import key) first.';
  end if;

  for c in select * from jsonb_array_elements(v_cats) loop
    select id into v_id from public.book_categories
      where public.book_key(name_en) = public.book_key(c->>'name_en')
         or public.book_key(name_ar) = public.book_key(c->>'name_ar')
      order by created_at
      limit 1;
    if v_id is null then
      select coalesce(max(sort), -1) + 1 into v_sort from public.book_categories;
      insert into public.book_categories (name_ar, name_en, color, icon, sort)
      values (c->>'name_ar', c->>'name_en', c->>'color', c->>'icon', v_sort)
      returning id into v_id;
    end if;
    v_ids := v_ids || jsonb_build_object(c->>'key', v_id);
  end loop;

  for b in select * from jsonb_array_elements(v_books) loop
    v_key := public.book_key(b->>'title') || '|' || public.book_key(b->>'author');
    if exists (
      select 1 from public.books x
      where x.import_key = v_key
         or (public.book_key(x.title) = public.book_key(b->>'title')
             and public.book_key(x.author) = public.book_key(b->>'author'))
    ) then
      v_kept := v_kept + 1;
      continue;
    end if;
    select coalesce(max(sort), -1) + 1 into v_sort from public.books
      where category_id = (v_ids->>(b->>'category'))::uuid;
    insert into public.books (
      title, alt_title, author, description, category_id, level, language, pages, year,
      cover_path, file_path, status, rights_checked, import_key, sort
    ) values (
      b->>'title',
      b->>'alt_title',
      b->>'author',
      b->>'description',
      (v_ids->>(b->>'category'))::uuid,
      b->>'level',
      'de',
      (b->>'pages')::integer,
      (b->>'year')::integer,
      b->>'cover_path',
      b->>'file_path',
      'published',
      true,
      v_key,
      v_sort
    );
    v_added := v_added + 1;
  end loop;

  raise notice 'german library: % books added, % already there', v_added, v_kept;
end
$german$;
