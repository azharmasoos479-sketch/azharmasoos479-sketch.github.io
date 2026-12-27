# Azhar AI v2.0 — Claude-style Chat + Workspace (بالکل فری)

اظہر ٹیکنالوجیز کی Claude جیسی مکمل ویب ایپ: AI chat + پورا workspace۔
یہ clean-room انٹرفیس ہے — اصل Anthropic/Claude کا ماڈل، کوڈ یا assets استعمال نہیں ہوئے۔

**Live:** https://masoodazhar.is-a.dev/azhar-ai/

## فیچرز
- **Chat:** sidebar، نئی چیٹ، تلاش (چیٹ + فائلیں)، pin/rename/delete، suggestion cards،
  ہموار streaming جواب + گزرا وقت، اصل Stop، markdown (table/code/quote/task list)،
  copy/edit/regenerate/retry، آواز سے لکھنا/سننا، فائل attach (گھسیٹ کر، paste کر کے،
  متن فائل اصل پڑھ کر AI کو جاتی ہے)، Artifacts panel (preview/code/copy/download/نئی tab)،
  chat export، اردو/English، dark/light/system، keyboard shortcuts (Ctrl+K, Ctrl+Shift+O)
- **Workspace:** Projects (بنانا/نام بدلنا/حذف)، file explorer + فائل تلاش،
  نئی فائل/فولڈر، rename/delete، import، code editor (tabs، dirty نشان، line numbers،
  syntax رنگ، auto-save، Find/Replace، Wrap، font سائز، Tab indent، Ctrl+S، Ctrl+/ comment،
  Ctrl+D duplicate، status bar)، HTML live preview (CSS/JS خود جڑتے ہیں، تبدیلی پر خود تازہ،
  موبائل/کمپیوٹر سائز، نئی tab)، JS run + console، فائل download، پورا project ZIP
- **AI + Workspace:** کھلی/منتخب (☑) فائلیں context میں جاتی ہیں؛ AI مکمل فائل دیتا ہے،
  Apply دبانے سے editor میں لگ جاتی ہے اور preview تازہ ہو جاتا ہے
- **Backup/Restore:** تمام chats + projects ایک JSON فائل میں اتار کر دوسرے موبائل/کمپیوٹر پر واپس لائیں
- Chats اور files browser کے localStorage میں محفوظ رہتی ہیں (v1 کا ڈیٹا اسی طرح چلتا ہے)

## بالکل فری — اور تیز
- ہوسٹنگ: GitHub Pages (فری)
- AI جواب: دونوں فری lanes **ایک ساتھ دوڑتی ہیں** (Pollinations free endpoint +
  Azhar AI free server) — جو پہلے جواب دے وہی دکھتا ہے، اس لیے انتظار کم لگتا ہے
- کوئی API key نہیں، کوئی signup نہیں، کوئی فیس نہیں، کوڈ میں کوئی secret نہیں
- دونوں lanes ناکام ہوں تو صاف اردو پیغام + «دوبارہ کوشش» بٹن آتا ہے
- صاف حد: فری متن ماڈل تصویر نہیں دیکھ سکتا — تصویر attach ہو تو ایپ یہ بات صاف بتاتی ہے
  اور AI اندازہ نہیں لگاتا؛ متن فائلیں اصل پڑھ کر جاتی ہیں

## چلانا
`index.html` ایک ہی فائل ہے — browser میں کھولیں یا GitHub Pages پر deploy کریں۔

— Azhar Technologies · WhatsApp 0329-3054784
