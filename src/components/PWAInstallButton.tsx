import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AppLanguage } from '../types/vocab';

interface PWAInstallButtonProps {
  compact?: boolean;
  language?: AppLanguage;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  language = 'vi',
}) => {
  const { isInstallable, isInstalled, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {isInstallable && (
        <button
          type="button"
          onClick={install}
          className={`inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 font-medium text-white hover:bg-slate-800 transition whitespace-nowrap shrink-0 cursor-pointer ${
            compact ? 'min-h-[40px] px-3 text-xs' : 'min-h-[44px] px-4 text-xs'
          }`}
        >
          <Download className="h-3.5 w-3.5" />
          <span>{language === 'vi' ? 'Cài thành App ngay' : 'Install App Now'}</span>
        </button>
      )}

      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'min-h-[40px] px-3 text-xs' : 'min-h-[44px] px-4 text-xs'
        }`}
      >
        <Smartphone className="h-3.5 w-3.5 text-slate-600" />
        <span>
          {language === 'vi'
            ? 'Tải App: Mobile · Tablet · Laptop / PC'
            : 'Install App: Mobile · Tablet · Laptop / PC'}
        </span>
      </button>

      {showGuide && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <h3 className="text-base font-semibold text-slate-900">
                {language === 'vi'
                  ? 'Cài thành App trên mọi thiết bị'
                  : 'Install as a Standalone App'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-3 text-xs leading-relaxed text-slate-600">
              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="font-semibold text-slate-900">
                  1. Mobile (Android / iOS)
                </div>
                <p className="mt-1">
                  {language === 'vi'
                    ? 'Mở web bằng trình duyệt (Chrome/Safari) → chạm menu hoặc nút Chia sẻ → chọn "Cài đặt ứng dụng" / "Thêm vào màn hình chính" để dùng như app riêng và học offline.'
                    : 'Open in browser (Chrome/Safari) → tap menu or Share → "Install app" / "Add to Home Screen" for standalone & offline use.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="font-semibold text-slate-900">
                  2. Tablet (iPad / Android Tablet)
                </div>
                <p className="mt-1">
                  {language === 'vi'
                    ? 'Thêm ra Màn hình chính để mở song song (Split View) cạnh Anki hoặc Notion, chạm 1 lần đẩy thẻ sang Anki rất gọn.'
                    : 'Add to Home Screen to run side-by-side (Split View) next to Anki or Notion.'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="font-semibold text-slate-900">
                  3. Laptop / PC (Chrome / Edge)
                </div>
                <p className="mt-1">
                  {language === 'vi'
                    ? 'Nhấn biểu tượng Cài đặt ở cuối thanh địa chỉ trình duyệt → Install để ghim thành app máy tính (hỗ trợ phím tắt Enter khi kiểm tra và phím 1–4 khi chấm mức nhớ).'
                    : 'Click the Install icon in the browser address bar → Install to run as a desktop app (supports Enter & 1–4 keyboard shortcuts).'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full min-h-[44px] rounded-xl bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 cursor-pointer"
            >
              {language === 'vi' ? 'Đã hiểu' : 'Got it'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
