import { useRef, useState } from 'react';

const portraits = [
  ['mo-dung-bac', 'Mộ Dung Bác', '慕容博', '#b89be6'],
  ['tieu-vien-son', 'Tiêu Viễn Sơn', '蕭遠山', '#df9058'],
  ['thien-son-dong-lao', 'Thiên Sơn Đồng Lão', '天山童姥', '#f98591'],
  ['ly-thu-thuy', 'Lý Thu Thủy', '李秋水', '#85e2d1'],
] as const;

export function PortraitGallery() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [focus, setFocus] = useState<number | null>(null);
  return (
    <>
      <button type="button" className="wx-btn text-sm !px-4 !py-2.5" onClick={() => {
        setFocus(null);
        dialog.current?.showModal();
      }}>Đồ giám</button>
      <dialog ref={dialog} aria-labelledby="gallery-title"
        className="m-auto w-[min(96vw,1060px)] max-h-[92dvh] overflow-auto bg-[#0d1320] text-[#fff0ca] border border-[#b38a49] backdrop:bg-black/80"
        onClick={event => { if (event.target === event.currentTarget) dialog.current?.close(); }}>
        <section className="p-3 sm:p-6">
          <header className="flex items-center justify-between gap-2 mb-4">
            <h2 id="gallery-title" className="m-0 text-lg sm:text-2xl font-bold">Đồ giám nhân vật</h2>
            <button type="button" className="wx-btn !py-1 !px-3 text-sm" onClick={() => dialog.current?.close()}>Đóng</button>
          </header>
          <div className={focus === null ? 'grid grid-cols-2 md:grid-cols-4 gap-2 sm:gap-3' : 'flex justify-center'}>
            {portraits.map(([id, name, hanzi, color], index) => (
              <button key={id} type="button" hidden={focus !== null && focus !== index}
                aria-label={(focus === null ? 'Phóng to ' : 'Thu nhỏ ') + name}
                className="border border-[#c69e594f] hover:border-[#ffdc90] py-3 min-w-0"
                style={{background: 'radial-gradient(ellipse at center,' + color + '30, #090d16 72%)',
                  cursor: focus === null ? 'zoom-in' : 'zoom-out'}}
                onClick={() => setFocus(focus === null ? index : null)}>
                <img src={'./sprites/' + id + '.svg'} alt={name}
                  className={focus === null ? 'w-full block' : 'block max-h-[57dvh] w-auto max-w-full'} />
                <span className="block tracking-[0.24em] text-xs my-1" style={{color}}>{hanzi}</span>
                <strong className="block text-sm sm:text-lg">{name}</strong>
              </button>
            ))}
          </div>
          {focus !== null && (
            <nav className="mt-3 flex items-center justify-center gap-3">
              <button type="button" className="wx-btn !py-1 !px-3" aria-label="Trước"
                onClick={() => setFocus((focus + portraits.length - 1) % portraits.length)}>←</button>
              <button type="button" className="wx-btn !py-1 !px-3" onClick={() => setFocus(null)}>Xem tất cả</button>
              <button type="button" className="wx-btn !py-1 !px-3" aria-label="Sau"
                onClick={() => setFocus((focus + 1) % portraits.length)}>→</button>
            </nav>
          )}
        </section>
      </dialog>
    </>
  );
}
