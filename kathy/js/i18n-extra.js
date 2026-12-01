/* =========================================================================
 * i18n-extra.js — 名片「正文」的多语言对照（第二层词典）
 *
 * 为什么用中英双语索引：在线版页面里这些字是英文原文（config 里写的是英文），
 * 单文件版是把中文烘焙进 HTML 的。同一份数据必须两种来源都能命中，
 * 所以每条都同时登记 en 与 zh 两个 key，运行时先查这里，再查 i18n.js。
 * ========================================================================= */
(function () {
  var ITEMS = [
    {
      en: 'Sales Team', zh: '销售团队',
      es: 'Equipo de Ventas', fr: 'Équipe Commerciale', de: 'Vertriebsteam',
      pt: 'Equipe de Vendas', ru: 'Отдел продаж', ar: 'فريق المبيعات',
      ja: '営業チーム', hi: 'सेल्स टीम'
    },
    {
      en: 'International Sales · Plastic Raw Materials',
      zh: '国际销售 · 塑料原料',
      es: 'Ventas Internacionales · Materias Primas Plásticas',
      fr: 'Ventes Internationales · Matières Premières Plastiques',
      de: 'Internationaler Vertrieb · Kunststoffrohstoffe',
      pt: 'Vendas Internacionais · Matérias-Primas Plásticas',
      ru: 'Международные продажи · Полимерное сырьё',
      ar: 'المبيعات الدولية · مواد بلاستيكية خام',
      ja: '国際営業 · プラスチック原料',
      hi: 'अंतरराष्ट्रीय बिक्री · प्लास्टिक कच्चा माल'
    },
    {
      en: 'Request a Quote & Loading Plan.',
      zh: '获取报价与装柜方案',
      es: 'Solicite cotización y plan de carga',
      fr: 'Demandez un devis et un plan de chargement',
      de: 'Angebot und Verladeplan anfordern',
      pt: 'Peça cotação e plano de carga',
      ru: 'Запросить цену и план загрузки',
      ar: 'اطلب عرض سعر وخطة تحميل',
      ja: '見積と積載プランのご依頼',
      hi: 'कोटेशन और लोडिंग प्लान मांगें'
    },
    {
      en: 'Dossier', zh: '公司档案',
      es: 'Ficha', fr: 'Dossier', de: 'Dossier', pt: 'Ficha',
      ru: 'Досье', ar: 'ملف الشركة', ja: '会社概要', hi: 'कंपनी प्रोफ़ाइल'
    },
    {
      en: 'Product Info', zh: '产品信息',
      es: 'Productos', fr: 'Produits', de: 'Produkte', pt: 'Produtos',
      ru: 'Продукция', ar: 'معلومات المنتج', ja: '製品情報', hi: 'उत्पाद जानकारी'
    },
    {
      en: 'Capability', zh: '供应能力',
      es: 'Capacidad', fr: 'Capacités', de: 'Kompetenz', pt: 'Capacidade',
      ru: 'Возможности', ar: 'القدرات', ja: '供給能力', hi: 'क्षमता'
    },
    {
      en: 'SCAN TO SAVE · vCard', zh: '扫码保存 · vCard',
      es: 'ESCANEE PARA GUARDAR · vCard', fr: 'SCANNEZ POUR ENREGISTRER · vCard',
      de: 'ZUM SPEICHERN SCANNEN · vCard', pt: 'ESCANEIE PARA SALVAR · vCard',
      ru: 'СКАНИРУЙТЕ, ЧТОБЫ СОХРАНИТЬ · vCard', ar: 'امسح للحفظ · vCard',
      ja: 'スキャンして保存 · vCard', hi: 'सेव करने के लिए स्कैन करें · vCard'
    },
    {
      en: 'CONTACT DETAILS', zh: '联系信息',
      es: 'DATOS DE CONTACTO', fr: 'COORDONNÉES', de: 'KONTAKTDATEN',
      pt: 'DADOS DE CONTATO', ru: 'КОНТАКТНЫЕ ДАННЫЕ', ar: 'بيانات التواصل',
      ja: '連絡先情報', hi: 'संपर्क विवरण'
    },
    {
      en: 'PLASTIC RAW MATERIALS', zh: '塑料原料',
      es: 'MATERIAS PRIMAS PLÁSTICAS', fr: 'MATIÈRES PREMIÈRES PLASTIQUES',
      de: 'KUNSTSTOFFROHSTOFFE', pt: 'MATÉRIAS-PRIMAS PLÁSTICAS',
      ru: 'ПОЛИМЕРНОЕ СЫРЬЁ', ar: 'مواد بلاستيكية خام',
      ja: 'プラスチック原料', hi: 'प्लास्टिक कच्चा माल'
    },
    {
      en: 'Luoyang 30,000–50,000 m² plant',
      zh: '洛阳 30,000–50,000 m² 厂房',
      es: 'Luoyang 30.000–50.000 m²',
      fr: 'Luoyang 30 000–50 000 m²',
      de: 'Luoyang 30.000–50.000 m²',
      pt: 'Luoyang 30.000–50.000 m²',
      ru: 'Лоян 30 000–50 000 м²',
      ar: 'لويانغ 30,000–50,000 م²',
      ja: '洛陽 30,000〜50,000 m²',
      hi: 'लुओयांग 30,000–50,000 m²'
    },
    {
      en: '301–500 staff · in-house R&D · 5–10 QA/QC',
      zh: '301–500 人 · 自有研发 · 5–10 名质检',
      es: '301–500 empleados · I+D propio · 5–10 QA/QC',
      fr: '301–500 salariés · R&D interne · 5–10 QA/QC',
      de: '301–500 Mitarbeiter · eigene F&E · 5–10 QA/QC',
      pt: '301–500 colaboradores · P&D próprio · 5–10 QA/QC',
      ru: '301–500 сотрудников · свои НИОКР · 5–10 QA/QC',
      ar: '301–500 موظف · بحث وتطوير داخلي · 5–10 جودة',
      ja: '301〜500 名 · 自社開発 · 品質管理 5〜10 名',
      hi: '301–500 कर्मचारी · इन-हाउस R&D · 5–10 QA/QC'
    },
    {
      en: 'Class 100k cleanroom',
      zh: '10 万级无尘车间',
      es: 'Sala limpia clase 100k',
      fr: 'Salle blanche classe 100k',
      de: 'Reinraum Klasse 100k',
      pt: 'Sala limpa classe 100k',
      ru: 'Чистая зона класса 100k',
      ar: 'غرفة نظيفة فئة 100k',
      ja: 'クラス 10 万クリーンルーム',
      hi: 'क्लास 100k क्लीनरूम'
    },
    {
      en: 'Since 2022 · 3+ years polymer export',
      zh: '2022 年成立 · 3 年以上聚合物出口',
      es: 'Desde 2022 · +3 años exportando polímeros',
      fr: 'Depuis 2022 · +3 ans d’export de polymères',
      de: 'Seit 2022 · 3+ Jahre Polymer-Export',
      pt: 'Desde 2022 · +3 anos exportando polímeros',
      ru: 'С 2022 года · 3+ года экспорта полимеров',
      ar: 'منذ 2022 · أكثر من 3 سنوات في تصدير البوليمرات',
      ja: '2022 年設立 · ポリマー輸出 3 年以上',
      hi: '2022 से · 3+ वर्ष पॉलिमर निर्यात'
    },
    {
      en: 'Henan Plasroot New Materials Co., Ltd. is wholly owned by Luoyang Dazi Plastic Industry',
      zh: '河南塑本道新材料有限公司为洛阳大资塑业全资子公司',
      es: 'Henan Plasroot New Materials Co., Ltd. es filial 100 % de Luoyang Dazi Plastic Industry',
      fr: 'Henan Plasroot New Materials Co., Ltd. est une filiale à 100 % de Luoyang Dazi Plastic Industry',
      de: 'Henan Plasroot New Materials Co., Ltd. ist eine 100 %-Tochter von Luoyang Dazi Plastic Industry',
      pt: 'A Henan Plasroot New Materials Co., Ltd. é subsidiária integral da Luoyang Dazi Plastic Industry',
      ru: 'Henan Plasroot New Materials Co., Ltd. — 100 % дочерняя компания Luoyang Dazi Plastic Industry',
      ar: 'شركة Henan Plasroot New Materials Co., Ltd. مملوكة بالكامل لشركة Luoyang Dazi Plastic Industry',
      ja: 'Henan Plasroot New Materials Co., Ltd. は洛陽大資塑業の100%子会社',
      hi: 'Henan Plasroot New Materials Co., Ltd. Luoyang Dazi Plastic Industry की पूर्ण स्वामित्व वाली सहायक कंपनी है'
    },
    {
      en: 'Luoyang, Henan, China',
      zh: '中国 河南 洛阳',
      es: 'Luoyang, Henan, China',
      fr: 'Luoyang, Henan, China',
      de: 'Luoyang, Henan, China',
      pt: 'Luoyang, Henan, China',
      ru: 'Лоян, Хэнань, Китай',
      ar: 'لويانغ، خنان، الصين',
      ja: '中国 河南省 洛陽市',
      hi: 'लुओयांग, हेनान, चीन'
    },
    {
      en: 'ISO 9001 / 14001 / OHSAS 18001 / 22000 (Intertek)',
      zh: 'ISO 9001 / 14001 / OHSAS 18001 / 22000（Intertek 审核）',
      es: 'ISO 9001 / 14001 / OHSAS 18001 / 22000 (auditado por Intertek)',
      fr: 'ISO 9001 / 14001 / OHSAS 18001 / 22000 (audité par Intertek)',
      de: 'ISO 9001 / 14001 / OHSAS 18001 / 22000 (von Intertek geprüft)',
      pt: 'ISO 9001 / 14001 / OHSAS 18001 / 22000 (auditado pela Intertek)',
      ru: 'ISO 9001 / 14001 / OHSAS 18001 / 22000 (аудит Intertek)',
      ar: 'ISO 9001 / 14001 / OHSAS 18001 / 22000 (بمراجعة Intertek)',
      ja: 'ISO 9001 / 14001 / OHSAS 18001 / 22000（Intertek 審査）',
      hi: 'ISO 9001 / 14001 / OHSAS 18001 / 22000 (Intertek ऑडिट)'
    },
    {
      en: 'INTERTEK VERIFIED',
      zh: 'INTERTEK 认证',
      es: 'VERIFICADO POR INTERTEK',
      fr: 'VÉRIFIÉ PAR INTERTEK',
      de: 'VON INTERTEK GEPRÜFT',
      pt: 'VERIFICADO PELA INTERTEK',
      ru: 'ПРОВЕРЕНО INTERTEK',
      ar: 'معتمد من INTERTEK',
      ja: 'INTERTEK 認証',
      hi: 'INTERTEK सत्यापित'
    },
    {
      en: 'IMDG COMPLIANT',
      zh: 'IMDG 合规',
      es: 'CONFORME IMDG',
      fr: 'CONFORME IMDG',
      de: 'IMDG-KONFORM',
      pt: 'CONFORME IMDG',
      ru: 'СООТВЕТСТВУЕТ IMDG',
      ar: 'مطابق لـ IMDG',
      ja: 'IMDG 適合',
      hi: 'IMDG अनुरूप'
    },
    {
      en: 'TRADE ASSURANCE',
      zh: '交易保障',
      es: 'GARANTÍA COMERCIAL',
      fr: 'GARANTIE COMMERCIALE',
      de: 'HANDELSGARANTIE',
      pt: 'GARANTIA COMERCIAL',
      ru: 'ГАРАНТИЯ СДЕЛКИ',
      ar: 'ضمان التجارة',
      ja: '取引保証',
      hi: 'ट्रेड गारंटी'
    },
    {
      en: 'Custom Compound',
      zh: '定制化合物',
      es: 'Compuesto a medida',
      fr: 'Compound sur mesure',
      de: 'Individuelle Compounds',
      pt: 'Composto sob medida',
      ru: 'Индивидуальные компаунды',
      ar: 'مركبات مخصصة',
      ja: 'カスタムコンパウンド',
      hi: 'कस्टम कंपाउंड'
    },
    {
      en: 'WhatsApp me',
      zh: 'WhatsApp 联系'
    },
    {
      en: 'Email',
      zh: '邮件'
    },
    {
      en: 'Online showroom',
      zh: '在线展厅'
    },
    {
      en: 'Not filled in yet',
      zh: '未补充，暂不可点'
    }
  ];

  var LANGS = ['en', 'zh', 'es', 'fr', 'de', 'pt', 'ru', 'ar', 'ja', 'hi'];
  var extra = {};

  LANGS.forEach(function (code) {
    var map = {};
    ITEMS.forEach(function (item) {
      var target = item[code];
      if (!target) return;
      if (item.en && item.en !== target) map[item.en] = target;
      if (item.zh && item.zh !== target) map[item.zh] = target;
    });
    extra[code] = map;
  });

  /* 「发现新版本 · 点击更新」的英文原文与中文原文不一致，单独补一条 */
  extra.en['发现新版本 · 点击更新'] = 'New version — tap to update';
  extra.es['发现新版本 · 点击更新'] = 'Nueva versión — pulse para actualizar';
  extra.fr['发现新版本 · 点击更新'] = 'Nouvelle version — toucher pour mettre à jour';
  extra.de['发现新版本 · 点击更新'] = 'Neue Version — zum Aktualisieren tippen';
  extra.pt['发现新版本 · 点击更新'] = 'Nova versão — toque para atualizar';
  extra.ru['发现新版本 · 点击更新'] = 'Доступна новая версия';
  extra.ar['发现新版本 · 点击更新'] = 'إصدار جديد — اضغط للتحديث';
  extra.ja['发现新版本 · 点击更新'] = '新しいバージョンがあります';
  extra.hi['发现新版本 · 点击更新'] = 'नया संस्करण — अपडेट के लिए दबाएँ';

  window.I18N.extra = extra;
})();
