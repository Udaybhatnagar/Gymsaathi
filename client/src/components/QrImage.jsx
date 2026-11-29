import { useEffect, useState } from 'react';
import QRCode from 'qrcode';

/** Renders text as a QR code image. */
export default function QrImage({ text, size = 240, label, className, onReady }) {
  const [image, setImage] = useState(null);
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(text, { width: size * 2, margin: 4, errorCorrectionLevel: 'M' })
      .then((src) => alive && setImage({ text, src }))
      .catch(() => alive && setImage({ text, failed: true }));
    return () => {
      alive = false;
    };
  }, [text, size]);
  const current = image?.text === text ? image : null;
  if (current?.failed) {
    return <p role="status" className="mt-4 text-sm text-red-700">The QR code couldn’t load. Use the check-in link.</p>;
  }
  return current?.src ? (
    <img src={current.src} alt={label || 'QR code'} width={size} height={size} className={className} onLoad={onReady} />
  ) : (
    <div style={{ width: size, height: size }} className={`animate-pulse rounded-xl bg-gray-100 ${className || ''}`} />
  );
}
