import { AppLanguage } from '../types/vocab';

export const TRANSLATIONS: Record<
  AppLanguage,
  {
    nav: {
      shelf: string;
      folders: string;
      practice: string;
      progress: string;
      bridge: string;
      settings: string;
    };
    hero: {
      titlePre: string;
      titleEm1: string;
      titleMid: string;
      titleEm2: string;
      subtitle: string;
      dailyRhythm: string;
      chunksUnit: string;
      enoughNote: string;
    };
    capture: {
      chunkLabel: string;
      sentenceLabel: string;
      meaningLabel: string;
      chunkPlaceholder: string;
      sentencePlaceholder: string;
      meaningPlaceholder: string;
      stage1: string;
      stage2: string;
      newFolderOption: string;
      newFolderPlaceholder: string;
      save: string;
      saved: string;
    };
    widget: {
      dailyFocusLabel: string;
      listen: string;
      listenWord: string;
      listenSentence: string;
      listenSlow: string;
      practiceNow: string;
      nextWord: string;
    };
    shelf: {
      title: string;
      countSuffix: string;
      showingLabel: string;
      tapHint: string;
      practicedLabel: string;
      meaningLabel: string;
      usageLabel: string;
      pushAnkiIpad: string;
      testChunk: string;
      openFolders: string;
      filterAll: string;
      sortLabel: string;
      sorts: {
        newest: string;
        az: string;
        needsReview: string;
        practiced: string;
      };
    };
    foldersPage: {
      heading: string;
      subheading: string;
      allTags: string;
      newFolder: string;
      editFolder: string;
      folderName: string;
      folderTag: string;
      folderPattern: string;
      folderImageLabel: string;
      uploadImage: string;
      imageUrlPlaceholder: string;
      clearImage: string;
      saveFolder: string;
      cancel: string;
      cardView: string;
      listView: string;
      dragHint: string;
      emptyFolder: string;
      moveLeft: string;
      moveRight: string;
      searchPlaceholder: string;
      statusAll: string;
      statusUnpracticed: string;
      statusPracticed: string;
      statusNeedsNotion: string;
      notionFlagLabel: string;
      notionDoneLabel: string;
      shortMeaningEnLabel: string;
      fullDefEnLabel: string;
      folderSortLabel: string;
      folderSorts: {
        newest: string;
        oldest: string;
        az: string;
        chunks: string;
        custom: string;
      };
      folderShow7: string;
      folderShowAll: string;
      expandMoreFolders: string;
      collapseFolders: string;
      showingFoldersCount: string;
    };
    practice: {
      typingMode: string;
      dictationMode: string;
      mcqMode: string;
      enMcqMode: string;
      viTypingMode: string;
      allStages: string;
      stage1: string;
      stage2: string;
      meaningCue: string;
      enMeaningCue: string;
      dictationCue: string;
      showHint: string;
      hideHint: string;
      typePlaceholder: string;
      dictationPlaceholder: string;
      viTypePlaceholder: string;
      check: string;
      showAnswer: string;
      skip: string;
      enterHint: string;
      correct: string;
      wrong: string;
      revealed: string;
      usagePrefix: string;
      ratePrompt: string;
      ratings: {
        again: string;
        hard: string;
        good: string;
        easy: string;
      };
      intervals: {
        again: string;
        hard: string;
        good: string;
        easy: string;
      };
      retry: string;
      empty: string;
    };
    progress: {
      heading: string;
      subheading: string;
      periods: {
        week: string;
        month: string;
        quarter: string;
        year: string;
      };
      stats: {
        captured: string;
        practiced: string;
        goalDays: string;
        streak: string;
        mastered: string;
        synced: string;
        activeDays: string;
      };
      ratingSummaryTitle: string;
      calendarTitle: string;
      calendarSubtitle: string;
      todayBtn: string;
      legendLoad: string;
      legendPractice: string;
      legendBoth: string;
      legendGoalMet: string;
      goalMetBadge: string;
      loadedUnit: string;
      practicedUnit: string;
      clearDay: string;
      dayItemsTitle: string;
      noDayItems: string;
      showMore: string;
      showLess: string;
      healthTitle: string;
      healthSubtitle: string;
      healthLoadPace: string;
      healthVocabMemory: string;
      healthPracticeCoverage: string;
      trendTitle: string;
      trendSubtitle: string;
      trendGoalLine: string;
      booksTitle: string;
      booksSubtitle: string;
      monthlyShelfTitle: string;
      monthlyShelfSubtitle: string;
    };
    bridge: {
      subTabSync: string;
      subTabGuide: string;
      heading: string;
      subheading: string;
      sheetTitle: string;
      sheetRole: string;
      waiting: string;
      webhookPlaceholder: string;
      showScript: string;
      hideScript: string;
      copyScript: string;
      copied: string;
      pushSheet: string;
      pushAllSheet: string;
      pullSheet: string;
      enrichSheet: string;
      copyTsv: string;
      sheetSetupSteps: [string, string, string, string];
      ankiTitle: string;
      ankiRole: string;
      unexported: string;
      noteTypePlaceholder: string;
      deck1Placeholder: string;
      deck2Placeholder: string;
      ankiHint: string;
      openAnkiIpad: string;
      fileUnexportedAnki: string;
      fileStage1: string;
      fileStage2: string;
      notionTitle: string;
      notionRole: string;
      notionOwnNote: string;
      notionPlaceholder: string;
      notionDesc: string;
      notionShowGuide: string;
      notionHideGuide: string;
      notionSetupSteps: [string, string, string, string];
      notionSyntaxTip: string;
      openNotion: string;
      pushNotion: string;
      pushAllNotion: string;
      pullNotion: string;
      copyNotionMd: string;
      copyNotionFlagged: string;
      notionFlaggedCount: string;
      kindle: {
        role: string;
        title: string;
        subtitle: string;
        uploadBtn: string;
        sampleBtn: string;
        pastePlaceholder: string;
        parsePasteBtn: string;
        rangeWeek: string;
        rangeMonth: string;
        rangeAll: string;
        skipDupes: string;
        autoFoldersNote: string;
        badgeChunk: string;
        badgeNotion: string;
        importBtn: string;
        clearPreview: string;
        importedMsg: string;
        parseError: string;
        storageNote: string;
      };
    };
    guide: {
      heading: string;
      intro: string;
      stage1Title: string;
      stage1Badge: string;
      stage1Body: string;
      stage1Example: string;
      stage2Title: string;
      stage2Badge: string;
      stage2Body: string;
      stage2Example: string;
      kindleTitle: string;
      kindleBadge: string;
      kindleBody: string;
      kindleBullets: [string, string, string];
      workflowTitle: string;
      steps: [string, string, string, string];
      aboutTitle: string;
      aboutBody: string;
    };
    settings: {
      title: string;
      tabLook: string;
      tabDisplay: string;
      languageLabel: string;
      colorModeLabel: string;
      modeLight: string;
      modeDark: string;
      themeLabel: string;
      customBgLabel: string;
      uploadBg: string;
      bgUrlPlaceholder: string;
      clearBg: string;
      bgModeOriginal: string;
      bgModeFrosted: string;
      bgTextLabel: string;
      bgTextAuto: string;
      bgTextWhite: string;
      bgTextDark: string;
      shelfDisplayLabel: string;
      shelfModes: {
        spines: string;
        grid: string;
        bricks: string;
        fan: string;
      };
      shelfMaxLabel: string;
      allItems: string;
      dailyGoalLabel: string;
      dailyPracticeGoalLabel: string;
      chunksPerDay: string;
      voiceSectionLabel: string;
      voiceAccentLabel: string;
      voiceAccentAuto: string;
      voiceGenderLabel: string;
      voiceGenderAuto: string;
      voiceGenderFemale: string;
      voiceGenderMale: string;
      voiceSystemLabel: string;
      voiceSystemAuto: string;
      voiceSpeedLabel: string;
      voiceTestBtn: string;
      voiceTestPhrase: string;
      close: string;
    };
    footer: {
      note: string;
      reset: string;
      offline: string;
    };
  }
> = {
  vi: {
    nav: {
      shelf: 'Kệ từ',
      folders: 'Thư mục',
      practice: 'Luyện tập',
      progress: 'Tiến độ',
      bridge: 'Cầu nối',
      settings: 'Cài đặt',
    },
    hero: {
      titlePre: 'Học đúng, học ',
      titleEm1: 'đủ',
      titleMid: ', dùng ',
      titleEm2: 'tự nhiên.',
      subtitle: 'Tóm gọn trong ngày · Luyện gõ & trắc nghiệm · Đồng bộ Sheet & Anki.',
      dailyRhythm: 'Nhịp hôm nay:',
      chunksUnit: 'cụm',
      enoughNote: 'Vừa đủ nhớ sâu',
    },
    capture: {
      chunkLabel: 'Cụm từ cần nhớ',
      sentenceLabel: 'Câu ngữ cảnh',
      meaningLabel: 'Nghĩa ngắn',
      chunkPlaceholder: 'Cụm từ (vd: gig work)',
      sentencePlaceholder: 'Câu văn thực tế chứa cụm từ...',
      meaningPlaceholder: 'Nghĩa ngắn gọn...',
      stage1: 'Stage 1 · Từ lõi',
      stage2: 'Stage 2 · Bài đọc',
      newFolderOption: '+ Tạo thư mục mới...',
      newFolderPlaceholder: 'Tên thư mục mới...',
      save: 'Lưu',
      saved: 'Đã lưu',
    },
    widget: {
      dailyFocusLabel: 'Daily Chunk',
      listen: 'Phát âm',
      listenWord: 'Nghe từ',
      listenSentence: 'Nghe câu',
      listenSlow: 'Chậm 0.75x',
      practiceNow: 'Luyện ngay',
      nextWord: 'Cụm khác',
    },
    shelf: {
      title: 'By The Chunks',
      countSuffix: 'cụm trên kệ',
      showingLabel: 'Đang hiện',
      tapHint: 'Chạm từng cụm để xem câu & đẩy sang Anki',
      practicedLabel: 'Đã ôn:',
      meaningLabel: 'Nghĩa gọn',
      usageLabel: 'Ngữ cảnh & Cách dùng',
      pushAnkiIpad: 'Đẩy Anki',
      testChunk: 'Test gõ câu này',
      openFolders: 'Quản lý Thư mục',
      filterAll: 'Tất cả',
      sortLabel: 'Sắp xếp',
      sorts: {
        newest: 'Mới nhất',
        az: 'A → Z',
        needsReview: 'Cần ôn trước',
        practiced: 'Đã ôn nhiều',
      },
    },
    foldersPage: {
      heading: 'Thư mục chủ đề (Folders)',
      subheading: 'Kéo thả để sắp xếp thứ tự thư mục, gắn tag chủ đề lớn, tùy chỉnh họa tiết hoặc ảnh bìa riêng.',
      allTags: 'Tất cả Tag',
      newFolder: '+ Thư mục mới',
      editFolder: 'Sửa thư mục',
      folderName: 'Tên thư mục',
      folderTag: 'Tag chủ đề lớn (vd: Work & Career)',
      folderPattern: 'Họa tiết bìa (theo Appearance)',
      folderImageLabel: 'Ảnh bìa tùy chỉnh (tải lên hoặc dán link)',
      uploadImage: 'Tải ảnh từ máy',
      imageUrlPlaceholder: 'Hoặc dán link ảnh...',
      clearImage: 'Bỏ ảnh',
      saveFolder: 'Lưu thư mục',
      cancel: 'Hủy',
      cardView: 'Dạng thẻ',
      listView: 'Danh sách',
      dragHint: 'Kéo thả thư mục để đổi vị trí',
      emptyFolder: 'Thư mục này chưa có cụm từ nào khớp bộ lọc.',
      moveLeft: 'Lùi',
      moveRight: 'Tiến',
      searchPlaceholder: 'Tìm cụm từ, nghĩa...',
      statusAll: 'Mọi trạng thái',
      statusUnpracticed: 'Chưa ôn',
      statusPracticed: 'Đã ôn',
      statusNeedsNotion: 'Cần chuyển Notion',
      notionFlagLabel: 'Cần chuyển Notion',
      notionDoneLabel: 'Đã chuyển Notion',
      shortMeaningEnLabel: 'Short EN:',
      fullDefEnLabel: 'Def EN:',
      folderSortLabel: 'Sắp xếp',
      folderSorts: {
        newest: 'Mới nhất',
        oldest: 'Cũ nhất',
        az: 'Tên A → Z',
        chunks: 'Nhiều cụm nhất',
        custom: 'Tùy chỉnh (kéo thả)',
      },
      folderShow7: '7 mới nhất (1 hàng)',
      folderShowAll: 'Tất cả',
      expandMoreFolders: 'Xem thêm',
      collapseFolders: 'Thu gọn (7 gần nhất)',
      showingFoldersCount: 'thư mục',
    },
    practice: {
      typingMode: 'Gõ từ (Việt → Anh)',
      dictationMode: 'Nghe chép chính tả',
      mcqMode: 'Trắc nghiệm câu',
      enMcqMode: 'Nghĩa EN → Chọn từ',
      viTypingMode: 'Từ vựng → Gõ Việt',
      allStages: 'Tất cả',
      stage1: 'Stage 1',
      stage2: 'Stage 2',
      meaningCue: 'Nghĩa Việt:',
      enMeaningCue: 'Short Meaning (EN):',
      dictationCue: 'Nghe âm thanh và chép lại đúng từ / cụm từ:',
      showHint: 'Hiện gợi ý nghĩa',
      hideHint: 'Ẩn gợi ý',
      typePlaceholder: 'gõ cụm từ tiếng Anh...',
      dictationPlaceholder: 'nghe và gõ từ / cụm từ...',
      viTypePlaceholder: 'gõ nghĩa tiếng Việt...',
      check: 'Kiểm tra',
      showAnswer: 'Xem đáp án',
      skip: 'Bỏ qua',
      enterHint: 'Nhấn Enter để kiểm tra',
      correct: 'Chính xác:',
      wrong: 'Đáp án đúng:',
      revealed: 'Đáp án:',
      usagePrefix: 'Usage:',
      ratePrompt: 'Mức độ ghi nhớ (Anki):',
      ratings: {
        again: 'Again',
        hard: 'Hard',
        good: 'Good',
        easy: 'Easy',
      },
      intervals: {
        again: 'Ôn lại (<10p)',
        hard: 'Khó (1 ngày)',
        good: 'Nhớ (3 ngày)',
        easy: 'Dễ (6 ngày)',
      },
      retry: 'Thử lại',
      empty: 'Chưa có cụm từ nào trong bộ lọc này.',
    },
    progress: {
      heading: 'Tiến độ & Lịch học',
      subheading: 'Theo dõi nhịp nạp từ và luyện tập hằng ngày theo 2 tiêu chuẩn mục tiêu trong Cài đặt.',
      periods: {
        week: 'Tuần',
        month: 'Tháng',
        quarter: 'Quý',
        year: 'Năm',
      },
      stats: {
        captured: 'Cụm đã nạp',
        practiced: 'Lượt ôn tập',
        goalDays: 'Ngày đạt mục tiêu',
        streak: 'Chuỗi hiện tại',
        mastered: 'Thành thạo (Good/Easy)',
        synced: 'Đã đẩy Sheet / Anki',
        activeDays: 'Ngày có hoạt động',
      },
      ratingSummaryTitle: 'Thống kê mức nhớ (Anki 4 mức)',
      calendarTitle: 'Lịch học theo tháng',
      calendarSubtitle: 'Ô ngày tự đánh dấu màu & tiến độ dựa theo mục tiêu Nạp từ + Luyện tập/ngày.',
      todayBtn: 'Tháng hiện tại',
      legendLoad: 'Nạp từ mới',
      legendPractice: 'Luyện tập',
      legendBoth: 'Nạp + Luyện tập',
      legendGoalMet: 'Đạt mục tiêu ngày',
      goalMetBadge: 'Đạt mục tiêu',
      loadedUnit: 'nạp',
      practicedUnit: 'ôn',
      clearDay: 'Xem tất cả',
      dayItemsTitle: 'Cụm từ ngày',
      noDayItems: 'Chưa có cụm từ nào được nạp trong ngày này.',
      showMore: 'Xem thêm',
      showLess: 'Thu gọn',
      healthTitle: 'Sức khỏe học tập',
      healthSubtitle: 'Tổng hợp nhịp nạp từ + tỷ lệ nhớ + độ phủ luyện tập.',
      healthLoadPace: 'Nhịp đạt mục tiêu',
      healthVocabMemory: 'Tỷ lệ nhớ (Good/Easy)',
      healthPracticeCoverage: 'Độ phủ đã luyện tập',
      trendTitle: 'Xu hướng hoạt động (Activity Trend)',
      trendSubtitle: 'Đường nét đứt = 100% mục tiêu ngày trong Cài đặt.',
      trendGoalLine: '100% Mục tiêu ngày',
      booksTitle: 'Thư mục / Đầu sách nổi bật',
      booksSubtitle: 'Xếp hạng theo số từ đã nạp, lượt ôn tập và mức thành thạo.',
      monthlyShelfTitle: 'Nhịp đọc & ôn theo 12 tháng',
      monthlyShelfSubtitle: 'So sánh lượng từ nạp và lượt luyện tập giữa các tháng trong năm.',
    },
    bridge: {
      subTabSync: 'Đồng bộ 3 App',
      subTabGuide: 'Hướng dẫn Stage 1 & 2',
      heading: 'Cầu nối Google Sheet · Notion · AnkiMobile iPad',
      subheading: 'Web giữ hàng chờ tạm trên máy. Dữ liệu dài hạn nằm ở Sheet & Notion; ôn ngắt quãng chạy trên Anki iPad.',
      sheetTitle: 'Google Sheet',
      sheetRole: '01 · Lưu dữ liệu gốc',
      waiting: 'chờ đẩy',
      webhookPlaceholder: 'Dán Apps Script Web App URL...',
      showScript: 'Lấy mã Apps Script (2 chiều)',
      hideScript: 'Ẩn mã Apps Script',
      copyScript: 'Copy mã Apps Script',
      copied: 'Đã copy!',
      pushSheet: 'Đẩy Sheet',
      pushAllSheet: 'Đồng bộ toàn bộ lên Sheet',
      pullSheet: 'Kéo về máy',
      enrichSheet: 'Tự điền Nghĩa / IPA / Vietsub',
      copyTsv: 'Copy TSV dán thủ công (17 cột)',
      sheetSetupSteps: [
        '1. Tạo Google Sheet mới → chọn Tiện ích mở rộng → Apps Script.',
        '2. Xóa hết code cũ, dán toàn bộ code bên trên vào và bấm Lưu (Ctrl+S).',
        '3. Bấm Run hàm setupSheet (không bấm Run doPost) để cấp quyền Sheet & kết nối ngoài. (Mẹo: nếu có GEMINI_API_KEY thì thêm vào Script Properties để định nghĩa A2/B1 thông minh hơn; không có vẫn tự dùng Từ điển + Dịch Việt miễn phí).',
        '4. Bấm Deploy → New deployment (hoặc Manage deployments → Edit → New version) → Web app → Anyone, copy link /exec dán vào ô trên.',
      ],
      ankiTitle: 'AnkiMobile (iPad)',
      ankiRole: '02 · Ôn ngắt quãng',
      unexported: 'chưa xuất',
      noteTypePlaceholder: 'Note Type (vd: Basic (type in the answer))',
      deck1Placeholder: 'Deck Stage 1',
      deck2Placeholder: 'Deck Stage 2',
      ankiHint: 'Chạm nút dưới để mở thẳng AnkiMobile trên iPad điền sẵn câu khuyết từ, hoặc tải file .txt 5 cột import hàng loạt.',
      openAnkiIpad: 'Mở cụm mới nhất trên Anki iPad',
      fileUnexportedAnki: 'Tải cụm mới chưa xuất',
      fileStage1: 'File Stage 1',
      fileStage2: 'File Stage 2',
      notionTitle: 'Notion Workspace',
      notionRole: '03 · Kho bài đọc 2 chiều',
      notionOwnNote: 'Không gian riêng của bạn',
      notionPlaceholder: 'Dán link trang Notion tổng của bạn...',
      notionDesc: 'Chỉ cần dán link trang Notion tổng. App tự tạo page con theo từng Folder, tránh trùng từ và kéo ngược từ vựng mới bạn ghi trên Notion về App → Sheet → Anki.',
      notionShowGuide: 'Hướng dẫn bật Notion 2 chiều',
      notionHideGuide: 'Ẩn hướng dẫn Notion',
      notionSetupSteps: [
        '1. Vào notion.so/my-integrations → New integration → Copy mã Internal Integration Secret.',
        '2. Mở Google Apps Script đã cài ở cột bên → dán code mới nhất (hỗ trợ cả Sheet + Notion) → vào ⚙️ Cài đặt dự án (Project Settings) → Script Properties → thêm NOTION_TOKEN = mã secret vừa copy.',
        '3. Bấm Deploy → Manage deployments → biểu tượng bút chì (Edit) → Version: New version → Deploy (giữ nguyên link /exec).',
        '4. Trên trang Notion tổng, bấm ••• góc phải → Connections → chọn integration của bạn rồi dán link trang Notion tổng vào ô trên.',
      ],
      notionSyntaxTip: 'Mẹo ghi từ mới khi đọc bài trên Notion: viết "**cụm từ** — nghĩa | câu ví dụ" hoặc dùng Bảng (Chunk | Nghĩa | Câu | Ghi chú) để kéo về App sạch sẽ, không dính văn bản bài báo.',
      openNotion: 'Mở trang Notion',
      pushNotion: 'Đẩy lên Notion',
      pushAllNotion: 'Đồng bộ toàn bộ Folder lên Notion',
      pullNotion: 'Kéo từ Notion',
      copyNotionMd: 'Copy Markdown thủ công',
      copyNotionFlagged: 'Copy mục gắn cờ',
      notionFlaggedCount: 'mục dài chờ chuyển',
      kindle: {
        role: '00 · Nguồn đọc Kindle (Cuối tuần)',
        title: 'Đồng bộ Kindle Vocabulary Builder & Highlights',
        subtitle: 'Cắm Kindle lấy file vocab.db (/system/vocabulary/vocab.db) hoặc My Clippings.txt (/documents/My Clippings.txt) vào cuối tuần. App tự chia Folder theo từng cuốn sách và đánh dấu các đoạn dài / cấu trúc ngữ pháp cần đưa sang Notion.',
        uploadBtn: 'Chọn file vocab.db / Clippings.txt',
        sampleBtn: 'Thử mẫu Kindle 1 tuần',
        pastePlaceholder: 'Hoặc dán trực tiếp nội dung My Clippings.txt / bảng từ (cụm từ | câu ngữ cảnh | tên sách | nghĩa)...',
        parsePasteBtn: 'Đọc dữ liệu đã dán',
        rangeWeek: '7 ngày qua',
        rangeMonth: '30 ngày qua',
        rangeAll: 'Tất cả',
        skipDupes: 'Bỏ qua từ đã có',
        autoFoldersNote: 'Tự động tạo / ghép Folder theo tên sách',
        badgeChunk: 'Chunk → Kệ từ / Anki',
        badgeNotion: 'Đoạn dài / Ngữ pháp → Notion',
        importBtn: 'Nạp vào Thư mục',
        clearPreview: 'Đóng bản xem trước',
        importedMsg: 'Đã nạp thành công & tự chia vào thư mục theo đầu sách!',
        parseError: 'Không đọc được định dạng file này. Hãy chọn vocab.db, My Clippings.txt hoặc .csv/.txt.',
        storageNote: 'Lưu trữ IndexedDB dung lượng lớn (chứa hàng chục nghìn cụm từ); bộ đọc vocab.db chỉ nạp khi bấm chọn file nên hoàn toàn nhẹ máy.',
      },
    },
    guide: {
      heading: 'Hướng dẫn Stage 1 / Stage 2 & Đồng bộ Kindle',
      intro: 'Để đọc tiểu thuyết tiếng Anh trên Kindle có động lực hơn mà không bị ngợp khi cập nhật từ mỗi ngày, quy trình kết hợp thêm nhịp tổng hợp cuối tuần từ Kindle:',
      stage1Title: 'Stage 1 — Từ lõi (Core)',
      stage1Badge: 'Cập nhật nhanh hoặc từ lookup đơn giản',
      stage1Body: 'Khi gặp cụm từ mới đắt giá (ví dụ: “gig” hoặc “silver lining”), chỉ giữ cụm lõi, câu ngữ cảnh gốc và nghĩa ngắn. Mục tiêu là khóa phản xạ nhận diện với gánh nặng tối thiểu.',
      stage1Example: 'Ví dụ Stage 1: “gig”, “silver lining”, “compound effect”.',
      stage2Title: 'Stage 2 — Mở rộng & Ngữ cảnh sâu',
      stage2Badge: 'Đào sâu bài đọc / Tiểu thuyết cuối tuần',
      stage2Body: 'Sau khi đọc xong bài báo trên Notion hoặc kết thúc 1 tuần đọc tiểu thuyết Kindle, các cụm collocation giá trị được đưa vào Stage 2; còn các đoạn văn dài hoặc cấu trúc ngữ pháp phức tạp được gắn cờ riêng để chuyển thẳng sang Notion.',
      stage2Example: 'Ví dụ Stage 2: “plateau of latent potential”, “app-based courier gigs”.',
      kindleTitle: 'Nhịp cuối tuần với Kindle (Vocabulary Builder + Highlights)',
      kindleBadge: 'Nhẹ máy · Dung lượng lớn (IndexedDB)',
      kindleBody: 'Thay vì vừa đọc tiểu thuyết vừa gõ lại từ, bạn cứ tra từ / highlight thoải mái trên Kindle cả tuần rồi cuối tuần nạp 1 lần:',
      kindleBullets: [
        '• Tự chia thư mục: Mỗi đầu sách trong vocab.db hoặc My Clippings.txt tự động ghép vào Folder cùng tên (hoặc tạo Folder mới).',
        '• Tự tách Chunk vs Notion: Cụm ngắn giữ ở Kệ từ để ôn gõ/trắc nghiệm & đẩy Anki; đoạn dài, câu nhiều mệnh đề hoặc cấu trúc ngữ pháp (đảo ngữ, mệnh đề điều kiện...) tự gắn cờ “Cần chuyển Notion”.',
        '• Dung lượng & hiệu năng: Toàn bộ dữ liệu lưu bằng IndexedDB (chứa hàng chục nghìn từ & ngữ cảnh, không bị giới hạn 5MB). Bộ đọc SQLite (.db) chỉ tải khi bạn bấm chọn file nên web vẫn mượt nhẹ.',
      ],
      workflowTitle: 'Nhịp vận hành 4 bước (Hàng ngày + Cuối tuần)',
      steps: [
        '1. Trong tuần: Đọc tiểu thuyết trên Kindle và tra từ vào Vocabulary Builder (hoặc thêm nhanh từ/cụm bắt gặp ở Kệ từ).',
        '2. Cuối tuần: Vào Cầu nối → Chọn vocab.db hoặc My Clippings.txt (lọc 7 ngày qua, bỏ qua từ trùng) để tự phân vào Folder từng cuốn sách.',
        '3. Phân luồng tự động: Các cụm ngắn ôn chủ động ở Luyện tập (Again · Hard · Good · Easy) và đẩy sang Anki / Google Sheet; các đoạn dài / cấu trúc ngữ pháp đã gắn cờ bấm 1 chạm “Copy mục gắn cờ Notion” để dán vào trang đọc Notion.',
        '4. Dữ liệu dài hạn nằm gọn ở Notion & Google Sheet, thẻ ôn ngắt quãng nằm ở Anki iPad, còn maro.pech giữ nhịp nhẹ nhàng hằng ngày.',
      ],
      aboutTitle: 'Về maro.pech',
      aboutBody: 'Không gian học ngoại ngữ cá nhân của maro.pech (Reading · Research · Reflections) — tối giản, đồng bộ mượt trên Mobile, Tablet và Laptop / PC.',
    },
    settings: {
      title: 'Cài đặt maro.pech',
      tabLook: 'Giao diện & Nền',
      tabDisplay: 'Hiển thị & Học',
      languageLabel: 'Ngôn ngữ',
      colorModeLabel: 'Chế độ',
      modeLight: 'Sáng',
      modeDark: 'Tối',
      themeLabel: 'Bảng màu cá nhân',
      customBgLabel: 'Ảnh nền tùy chỉnh',
      uploadBg: 'Tải ảnh',
      bgUrlPlaceholder: 'Dán link ảnh nền...',
      clearBg: 'Bỏ ảnh',
      bgModeOriginal: 'Ảnh gốc',
      bgModeFrosted: 'Phủ mờ',
      bgTextLabel: 'Chữ tiêu đề trên ảnh',
      bgTextAuto: 'Tự động',
      bgTextWhite: 'Chữ trắng',
      bgTextDark: 'Chữ tối',
      shelfDisplayLabel: 'Kiểu hiển thị By The Chunks',
      shelfModes: {
        spines: 'Gáy sách',
        grid: 'Ô vuông',
        bricks: 'Gạch xếp',
        fan: 'Xòe quạt',
      },
      shelfMaxLabel: 'Số từ hiển thị',
      allItems: 'Tất cả',
      dailyGoalLabel: 'Mục tiêu nạp / ngày',
      dailyPracticeGoalLabel: 'Mục tiêu ôn / ngày',
      chunksPerDay: 'cụm / ngày',
      voiceSectionLabel: 'Giọng đọc tiếng Anh (Toàn app)',
      voiceAccentLabel: 'Giọng vùng',
      voiceAccentAuto: 'Tự động',
      voiceGenderLabel: 'Giới tính',
      voiceGenderAuto: 'Tự động',
      voiceGenderFemale: 'Nữ',
      voiceGenderMale: 'Nam',
      voiceSystemLabel: 'Giọng trên thiết bị',
      voiceSystemAuto: 'Tự chọn theo vùng & giới tính',
      voiceSpeedLabel: 'Tốc độ',
      voiceTestBtn: 'Nghe thử',
      voiceTestPhrase: 'Learn right, learn enough, and use English naturally.',
      close: 'Xong',
    },
    footer: {
      note: 'maro.pech · Học theo chunking & ngữ cảnh',
      reset: 'Khôi phục dữ liệu mẫu',
      offline: 'Đang offline — Dữ liệu lưu tạm trên máy.',
    },
  },
  en: {
    nav: {
      shelf: 'Shelf',
      folders: 'Folders',
      practice: 'Practice',
      progress: 'Progress',
      bridge: 'Bridge',
      settings: 'Settings',
    },
    hero: {
      titlePre: 'Learn right, learn ',
      titleEm1: 'enough',
      titleMid: ', use ',
      titleEm2: 'naturally.',
      subtitle: 'Focused daily view · Typing & MCQ · Sync with Google Sheet & Anki.',
      dailyRhythm: 'Today:',
      chunksUnit: 'chunks',
      enoughNote: 'Optimal retention pace',
    },
    capture: {
      chunkLabel: 'Target Chunk',
      sentenceLabel: 'Context Sentence',
      meaningLabel: 'Short Meaning',
      chunkPlaceholder: 'Chunk (e.g. gig work)',
      sentencePlaceholder: 'Real context sentence containing the chunk...',
      meaningPlaceholder: 'Short meaning...',
      stage1: 'Stage 1 · Core',
      stage2: 'Stage 2 · Deep',
      newFolderOption: '+ Create new folder...',
      newFolderPlaceholder: 'New folder name...',
      save: 'Save',
      saved: 'Saved',
    },
    widget: {
      dailyFocusLabel: 'Daily Chunk',
      listen: 'Pronounce',
      listenWord: 'Word',
      listenSentence: 'Sentence',
      listenSlow: 'Slow 0.75x',
      practiceNow: 'Practice',
      nextWord: 'Next',
    },
    shelf: {
      title: 'By The Chunks',
      countSuffix: 'on shelf',
      showingLabel: 'Showing',
      tapHint: 'Tap any item to inspect context & send to Anki',
      practicedLabel: 'Practiced:',
      meaningLabel: 'Short Meaning',
      usageLabel: 'Context & Usage',
      pushAnkiIpad: 'Send to Anki',
      testChunk: 'Type-test this',
      openFolders: 'Manage Folders',
      filterAll: 'All',
      sortLabel: 'Sort by',
      sorts: {
        newest: 'Newest',
        az: 'A → Z',
        needsReview: 'Needs review',
        practiced: 'Most practiced',
      },
    },
    foldersPage: {
      heading: 'Topic Folders',
      subheading: 'Drag folders to reorder, group under big topic tags, customize cover patterns or upload your own cover image.',
      allTags: 'All Tags',
      newFolder: '+ New Folder',
      editFolder: 'Edit Folder',
      folderName: 'Folder title',
      folderTag: 'Big topic tag (e.g. Work & Career)',
      folderPattern: 'Cover pattern (synced with Appearance)',
      folderImageLabel: 'Custom cover image (upload or paste URL)',
      uploadImage: 'Upload image',
      imageUrlPlaceholder: 'Or paste image URL...',
      clearImage: 'Clear image',
      saveFolder: 'Save folder',
      cancel: 'Cancel',
      cardView: 'Cards',
      listView: 'List',
      dragHint: 'Drag folders to reorder',
      emptyFolder: 'No chunks match this filter.',
      moveLeft: 'Prev',
      moveRight: 'Next',
      searchPlaceholder: 'Search chunk, meaning...',
      statusAll: 'All status',
      statusUnpracticed: 'Unpracticed',
      statusPracticed: 'Practiced',
      statusNeedsNotion: 'Needs Notion',
      notionFlagLabel: 'Send to Notion',
      notionDoneLabel: 'Sent to Notion',
      shortMeaningEnLabel: 'Short EN:',
      fullDefEnLabel: 'Def EN:',
      folderSortLabel: 'Sort',
      folderSorts: {
        newest: 'Newest',
        oldest: 'Oldest',
        az: 'Name A → Z',
        chunks: 'Most chunks',
        custom: 'Custom (drag)',
      },
      folderShow7: 'Latest 7 (1 row)',
      folderShowAll: 'All',
      expandMoreFolders: 'Show more',
      collapseFolders: 'Show 7 latest',
      showingFoldersCount: 'folders',
    },
    practice: {
      typingMode: 'Type Chunk',
      dictationMode: 'Dictation',
      mcqMode: 'Context MCQ',
      enMcqMode: 'EN Cue → Pick Word',
      viTypingMode: 'Word → Type VI',
      allStages: 'All',
      stage1: 'Stage 1',
      stage2: 'Stage 2',
      meaningCue: 'Meaning:',
      enMeaningCue: 'Short Meaning (EN):',
      dictationCue: 'Listen carefully and type the exact word or phrase:',
      showHint: 'Show meaning hint',
      hideHint: 'Hide hint',
      typePlaceholder: 'type the English chunk...',
      dictationPlaceholder: 'type what you hear...',
      viTypePlaceholder: 'type Vietnamese meaning...',
      check: 'Check',
      showAnswer: 'Show Answer',
      skip: 'Skip',
      enterHint: 'Press Enter to check',
      correct: 'Correct:',
      wrong: 'Answer:',
      revealed: 'Answer:',
      usagePrefix: 'Usage:',
      ratePrompt: 'Rate recall (Anki):',
      ratings: {
        again: 'Again',
        hard: 'Hard',
        good: 'Good',
        easy: 'Easy',
      },
      intervals: {
        again: '<10m',
        hard: '1 day',
        good: '3 days',
        easy: '6 days',
      },
      retry: 'Try again',
      empty: 'No chunks match this filter.',
    },
    progress: {
      heading: 'Progress & Study Calendar',
      subheading: 'Track daily word loading and active practice against your two daily Settings goals.',
      periods: {
        week: 'Week',
        month: 'Month',
        quarter: 'Quarter',
        year: 'Year',
      },
      stats: {
        captured: 'Chunks Loaded',
        practiced: 'Practice Recalls',
        goalDays: 'Goal Days',
        streak: 'Current Streak',
        mastered: 'Mastered (Good/Easy)',
        synced: 'Synced Sheet/Anki',
        activeDays: 'Active Days',
      },
      ratingSummaryTitle: 'Anki 4-Level Recall Stats',
      calendarTitle: 'Monthly Study Calendar',
      calendarSubtitle: 'Day cells reflect your Daily Load + Daily Practice targets from Settings.',
      todayBtn: 'Current month',
      legendLoad: 'Loaded chunks',
      legendPractice: 'Practice recalls',
      legendBoth: 'Load + Practice',
      legendGoalMet: 'Daily goal met',
      goalMetBadge: 'Goal met',
      loadedUnit: 'load',
      practicedUnit: 'prac',
      clearDay: 'Show all',
      dayItemsTitle: 'Chunks on',
      noDayItems: 'No chunks loaded on this day.',
      showMore: 'Show more',
      showLess: 'Show less',
      healthTitle: 'Learning Health',
      healthSubtitle: 'Combined goal pace, memory recall rate, and practice coverage.',
      healthLoadPace: 'Daily goal pace',
      healthVocabMemory: 'Vocabulary memory',
      healthPracticeCoverage: 'Practice coverage',
      trendTitle: 'Activity Trend',
      trendSubtitle: 'Dashed line = 100% of daily targets configured in Settings.',
      trendGoalLine: '100% Daily Target',
      booksTitle: 'Top Books & Folders',
      booksSubtitle: 'Ranked by chunks loaded, practice recalls, and mastered items.',
      monthlyShelfTitle: 'Monthly Reading Shelf',
      monthlyShelfSubtitle: 'Compare monthly loaded chunks and practice recalls across the year.',
    },
    bridge: {
      subTabSync: '3-App Sync',
      subTabGuide: 'Stage 1 & 2 Guide',
      heading: 'Google Sheet · Notion · AnkiMobile iPad Bridge',
      subheading: 'This app acts as a fast staging widget. Long-term logs live in Sheet & Notion; spaced repetition runs in Anki iPad.',
      sheetTitle: 'Google Sheet',
      sheetRole: '01 · Primary Log',
      waiting: 'pending',
      webhookPlaceholder: 'Paste Apps Script Web App URL...',
      showScript: 'Get 2-way Apps Script',
      hideScript: 'Hide Apps Script',
      copyScript: 'Copy Apps Script',
      copied: 'Copied!',
      pushSheet: 'Push Sheet',
      pushAllSheet: 'Sync all rows to Sheet',
      pullSheet: 'Pull from Sheet',
      enrichSheet: 'Auto-fill IPA / CEFR / Meaning',
      copyTsv: 'Copy TSV manually (17 cols)',
      sheetSetupSteps: [
        '1. Open a new Google Sheet → Extensions → Apps Script.',
        '2. Clear old code, paste the snippet above, and Save (Ctrl+S).',
        '3. Run setupSheet once (never Run doPost) to grant Sheet & external API access. (Optional: add GEMINI_API_KEY in Script Properties for A2/B1 simplified EN definitions; otherwise free Dictionary API + Google Translate runs automatically.)',
        '4. Click Deploy → New deployment (or Manage deployments → Edit → New version) → Web app → Anyone, and paste the /exec URL above.',
      ],
      ankiTitle: 'AnkiMobile (iPad)',
      ankiRole: '02 · Spaced Repetition',
      unexported: 'unexported',
      noteTypePlaceholder: 'Note Type (e.g. Basic (type in the answer))',
      deck1Placeholder: 'Stage 1 Deck',
      deck2Placeholder: 'Stage 2 Deck',
      ankiHint: 'Tap below to launch AnkiMobile on iPad pre-filled with the context gap, or download a 5-column .txt batch file.',
      openAnkiIpad: 'Open latest chunk in Anki iPad',
      fileUnexportedAnki: 'Download unexported',
      fileStage1: 'Stage 1 .txt',
      fileStage2: 'Stage 2 .txt',
      notionTitle: 'Notion Workspace',
      notionRole: '03 · 2-Way Reading Hub',
      notionOwnNote: 'Your custom workspace',
      notionPlaceholder: 'Paste your root Notion page URL...',
      notionDesc: 'Paste just your root Notion hub link. The app creates sub-pages per Folder without duplicates and pulls newly added Notion vocabulary back to App → Sheet → Anki.',
      notionShowGuide: '2-Way Notion Setup Guide',
      notionHideGuide: 'Hide Notion Guide',
      notionSetupSteps: [
        '1. Go to notion.so/my-integrations → New integration → Copy your Internal Integration Secret.',
        '2. Open your Google Apps Script project → paste the updated script (handles both Sheet & Notion) → go to ⚙️ Project Settings → Script Properties → add NOTION_TOKEN = your secret.',
        '3. Click Deploy → Manage deployments → Edit (pencil) → Version: New version → Deploy (keeps the same /exec URL).',
        '4. Open your root Notion page → ••• top right → Connections → connect your integration, then paste the root page URL above.',
      ],
      notionSyntaxTip: 'Tip for adding vocab in Notion: write "**chunk** — meaning | context sentence" or use a Table (Chunk | Meaning | Context | Usage) so pulls ignore long article prose.',
      openNotion: 'Open Notion',
      pushNotion: 'Push Notion',
      pushAllNotion: 'Sync all Folders to Notion',
      pullNotion: 'Pull from Notion',
      copyNotionMd: 'Copy Markdown manually',
      copyNotionFlagged: 'Copy flagged',
      notionFlaggedCount: 'long items waiting',
      kindle: {
        role: '00 · Kindle Reading Source (Weekly)',
        title: 'Kindle Vocabulary Builder & Highlights Sync',
        subtitle: 'Each weekend, drop in vocab.db (/system/vocabulary/vocab.db) or My Clippings.txt (/documents/My Clippings.txt). Words auto-sort into book folders, while long passages & complex grammar are flagged for Notion.',
        uploadBtn: 'Pick vocab.db / Clippings.txt',
        sampleBtn: 'Try 1-Week Sample Batch',
        pastePlaceholder: 'Or paste My Clippings.txt / lines (chunk | context sentence | book title | meaning)...',
        parsePasteBtn: 'Parse pasted text',
        rangeWeek: 'Last 7 days',
        rangeMonth: 'Last 30 days',
        rangeAll: 'All time',
        skipDupes: 'Skip existing',
        autoFoldersNote: 'Auto-groups into Folders by book title',
        badgeChunk: 'Chunk → Shelf / Anki',
        badgeNotion: 'Long / Grammar → Notion',
        importBtn: 'Import to Folders',
        clearPreview: 'Close preview',
        importedMsg: 'Imported & sorted into book folders!',
        parseError: 'Could not read that file. Choose vocab.db, My Clippings.txt, or .csv/.txt.',
        storageNote: 'Backed by IndexedDB high-capacity storage (tens of thousands of chunks); the SQLite reader only loads on demand when picking a .db file.',
      },
    },
    guide: {
      heading: 'Stage 1 / Stage 2 & Kindle Weekly Guide',
      intro: 'To make English novel reading on Kindle rewarding without daily friction, pair quick daily captures with a relaxed weekly Kindle sync:',
      stage1Title: 'Stage 1 — Core Anchor',
      stage1Badge: 'Fast capture or single lookup',
      stage1Body: 'When you meet a useful phrase (e.g. “gig” or “silver lining”), save only the core chunk, original usage sentence, and concise meaning. Zero friction.',
      stage1Example: 'Stage 1 examples: “gig”, “silver lining”, “compound effect”.',
      stage2Title: 'Stage 2 — Deep Context & Structure',
      stage2Badge: 'After reading articles or weekly novel review',
      stage2Body: 'After finishing a Notion article or your weekly Kindle chapters, keep sharp collocations in Stage 2 while long paragraphs or rich grammar patterns are automatically flagged for Notion.',
      stage2Example: 'Stage 2 examples: “plateau of latent potential”, “app-based courier gigs”.',
      kindleTitle: 'Weekly Kindle Sync (Vocabulary Builder + Highlights)',
      kindleBadge: 'Lightweight · High-Capacity IndexedDB',
      kindleBody: 'Look up words and highlight freely all week on Kindle without interrupting your novel, then import once on the weekend:',
      kindleBullets: [
        '• Auto-Folder by Book: Every book title in vocab.db or My Clippings.txt automatically matches or creates its own Folder.',
        '• Smart Notion Flagging: Short chunks stay on Shelf for typing/MCQ & Anki; long passages or complex grammar patterns are flagged “Send to Notion”.',
        '• Fast & Spacious: Stored in IndexedDB (hundreds of MB, easily holding 20,000+ chunks). The SQLite reader only lazy-loads when opening a .db file.',
      ],
      workflowTitle: '4-Step Flow (Daily + Weekly)',
      steps: [
        '1. All week: Read English novels on Kindle (using Vocabulary Builder lookups) or log phrases directly on Shelf.',
        '2. Weekend: Open Bridge → Import vocab.db or My Clippings.txt (Last 7 days, skip duplicates) to auto-file into book folders.',
        '3. Smart split: Practice concise chunks in Practice (Again · Hard · Good · Easy) & push to Anki / Sheet; copy flagged long passages/grammar in 1 click into Notion.',
        '4. Long-term notes live in Notion & Google Sheet, spaced repetition runs on Anki iPad, and maro.pech stays light and fast.',
      ],
      aboutTitle: 'About maro.pech',
      aboutBody: 'Personal language learning companion by maro.pech (Reading · Research · Reflections) — built for Mobile, Tablet, and Laptop / PC.',
    },
    settings: {
      title: 'maro.pech Settings',
      tabLook: 'Look & Theme',
      tabDisplay: 'Display & Study',
      languageLabel: 'Language',
      colorModeLabel: 'Mode',
      modeLight: 'Light',
      modeDark: 'Dark',
      themeLabel: 'Appearance Palette',
      customBgLabel: 'Custom Background',
      uploadBg: 'Upload',
      bgUrlPlaceholder: 'Paste background URL...',
      clearBg: 'Reset',
      bgModeOriginal: 'Original',
      bgModeFrosted: 'Frosted',
      bgTextLabel: 'Header text on photo',
      bgTextAuto: 'Auto',
      bgTextWhite: 'White',
      bgTextDark: 'Dark',
      shelfDisplayLabel: 'By The Chunks Layout',
      shelfModes: {
        spines: 'Spines',
        grid: 'Grid',
        bricks: 'Bricks',
        fan: 'Fan Deck',
      },
      shelfMaxLabel: 'Max visible',
      allItems: 'All',
      dailyGoalLabel: 'Daily load target',
      dailyPracticeGoalLabel: 'Daily practice target',
      chunksPerDay: 'chunks / day',
      voiceSectionLabel: 'English Voice (App-wide)',
      voiceAccentLabel: 'Accent',
      voiceAccentAuto: 'Auto',
      voiceGenderLabel: 'Gender',
      voiceGenderAuto: 'Auto',
      voiceGenderFemale: 'Female',
      voiceGenderMale: 'Male',
      voiceSystemLabel: 'Device Voice',
      voiceSystemAuto: 'Auto match accent & gender',
      voiceSpeedLabel: 'Speed',
      voiceTestBtn: 'Test',
      voiceTestPhrase: 'Learn right, learn enough, and use English naturally.',
      close: 'Done',
    },
    footer: {
      note: 'maro.pech · Contextual Chunking Bridge',
      reset: 'Reset sample data',
      offline: 'Offline — Changes cached locally.',
    },
  },
};
