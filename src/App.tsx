import React, { useEffect, useMemo, useRef, useState } from 'react';

type Radii = {
    tl: boolean;
    tr: boolean;
    br: boolean;
    bl: boolean;
};

type Piece = {
    id: number;
    x: number;
    y: number;
    w: number;
    h: number;
    color: string;
    borderColor: string;
    radii: Radii;
    z: number;
};

const PILL_RADIUS = 20;
const MIN_PILL_SIZE = 20;
const MIN_PART_SIZE = 10;
const BORDER_PX = 1;

function clamp(n: number, min: number, max: number) {
    return Math.max(min, Math.min(max, n));
}

function randInt(min: number, max: number) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateColor() {
    const h = randInt(0, 360);
    const s = randInt(60, 80);
    const lFill = randInt(52, 66);
    const lBorder = clamp(lFill - 20, 15, 55);
    return {
        fill: `hsl(${h} ${s}% ${lFill}% / .5)`,
        border: `hsl(${h} ${s}% ${lBorder}%)`,
    };
}

function borderRadiusStyle(r: Radii) {
    return {
        borderTopLeftRadius: r.tl ? `${PILL_RADIUS}px` : '0px',
        borderTopRightRadius: r.tr ? `${PILL_RADIUS}px` : '0px',
        borderBottomRightRadius: r.br ? `${PILL_RADIUS}px` : '0px',
        borderBottomLeftRadius: r.bl ? `${PILL_RADIUS}px` : '0px',
    } as React.CSSProperties;
}

export default function App() {
    const containerRef = useRef<HTMLDivElement | null>(null);
    const [pieces, setPieces] = useState<Piece[]>([]);
    const [mouse, setMouse] = useState({ x: 0, y: 0 });

    const [piece, setPiece] = useState<{ id: number | null; moved: boolean }>({
        id: null,
        moved: false,
    });
    const [onPieceClick, setOnPeiceClick] = useState(false);

    useEffect(() => {
        console.log(onPieceClick, 'onPieceClick', piece.id);

        if (onPieceClick && piece.id !== null && !piece.moved) {
            handleSplitClick();

            setPiece({ id: null, moved: false });
            setOnPeiceClick(false);
        }
    }, [piece]);

    const drag = useRef<{
        id: number | null;
        offX: number;
        offY: number;
        moved: boolean;
    }>({ id: null, offX: 0, offY: 0, moved: false });

    const drawing = useRef<{
        active: boolean;
        startX: number;
        startY: number;
        x: number;
        y: number;
        w: number;
        h: number;
    }>({ active: false, startX: 0, startY: 0, x: 0, y: 0, w: 0, h: 0 });

    const suppressNextClick = useRef(false);
    const nextId = useRef(1);
    const topZ = useMemo(() => {
        return pieces.reduce((m, p) => Math.max(m, p.z), 0);
    }, [pieces]);

    function getLocalPoint(e: React.MouseEvent | MouseEvent) {
        const rect = containerRef.current!.getBoundingClientRect();
        return {
            x: (e as MouseEvent).clientX - rect.left,
            y: (e as MouseEvent).clientY - rect.top,
        };
    }

    function onMouseMove(e: React.MouseEvent) {
        if (!containerRef.current) return;
        const pt = getLocalPoint(e);
        setMouse(pt);

        // Dragging piece
        if (drag.current.id !== null) {
            const id = drag.current.id;
            const nx = pt.x - drag.current.offX;
            const ny = pt.y - drag.current.offY;
            drag.current.moved = true;
            setPieces((prev) =>
                prev.map((p) => (p.id === id ? { ...p, x: nx, y: ny } : p))
            );
            setPiece({ id, moved: true });
            console.log('dragging', id);
        }
        // Drawing new pill
        if (drawing.current.active) {
            const dx = pt.x - drawing.current.startX;
            const dy = pt.y - drawing.current.startY;
            if (Math.abs(dx) < MIN_PART_SIZE || Math.abs(dy) < MIN_PART_SIZE)
                return;
            const w = Math.abs(dx);
            const h = Math.abs(dy);
            const x =
                dx >= 0 ? drawing.current.startX : drawing.current.startX - w;
            const y =
                dy >= 0 ? drawing.current.startY : drawing.current.startY - h;
            drawing.current = { ...drawing.current, x, y, w, h };
            // Force loop state change to render preview by cloning a dummy state:
            // setMouse triggers render already; preview reads drawing ref directly.
        }
        // handleSplitClick();
    }

    function targetIsPiece(target: EventTarget | null): number | null {
        if (!(target instanceof HTMLElement)) return null;
        const dataId = target.dataset.pieceId;
        return dataId ? parseInt(dataId, 10) : null;
    }

    function onContainerMouseDown(e: React.MouseEvent) {
        console.log('on Container Mouse Down');

        const hitId = targetIsPiece(e.target);
        if (hitId !== null) return; // piece mousedown handles dragging
        if (!containerRef.current) return;

        const pt = getLocalPoint(e);
        drawing.current = {
            active: true,
            startX: pt.x,
            startY: pt.y,
            x: pt.x,
            y: pt.y,
            w: 0,
            h: 0,
        };
    }

    function onContainerMouseUp() {
        // Finish drawing
        if (drawing.current.active) {
            const { x, y, w, h } = drawing.current;
            drawing.current.active = false;
            if (w >= MIN_PILL_SIZE && h >= MIN_PILL_SIZE) {
                const { fill, border } = generateColor();
                const id = nextId.current++;
                setPieces((prev) => [
                    ...prev,
                    {
                        id,
                        x,
                        y,
                        w,
                        h,
                        color: fill,
                        borderColor: border,
                        radii: { tl: true, tr: true, br: true, bl: true },
                        z: topZ + 1,
                    },
                ]);
                suppressNextClick.current = true; // avoid immediate split after draw
            }
        }

        // Finish dragging
        if (drag.current.id !== null) {
            if (drag.current.moved) {
                suppressNextClick.current = true; // avoid splitting after drag
            }
            drag.current = { id: null, offX: 0, offY: 0, moved: false };
        }
    }

    function onPieceMouseDown(e: React.MouseEvent, id: number) {
        setOnPeiceClick(true);
        setPiece({ id, moved: false });
        e.stopPropagation();
        const pt = getLocalPoint(e);
        const piece = pieces.find((p) => p.id === id);
        console.log(piece, 'piece', id);

        if (!piece) return;

        // Raise z
        const newTop = topZ + 1;
        setPieces((prev) =>
            prev.map((p) => (p.id === id ? { ...p, z: newTop } : p))
        );
        console.log(pt.x, pt.y, 'pt');
        console.log(
            piece.x,
            piece.y,
            piece.x + piece.w,
            piece.y + piece.h,
            'piece'
        );

        drag.current = {
            id,
            offX: pt.x - piece.x,
            offY: pt.y - piece.y,
            moved: false,
        };
        console.log('exiting on Piece Mouse Down');

        if (pt.x - piece.x == 0 && pt.y - piece.y == 0) {
            handleSplitClick();
        }
        console.log(piece, 'piece', id);
        console.log('==-=-=-=-=-=-=-=-=-=-=-=--=-=-=-=-=-=-');
    }

    function movePieceAwayFromVertical(p: Piece, xLine: number): Piece {
        const center = p.x + p.w / 2;
        const moveLeft = center > xLine;
        const newX = moveLeft ? xLine - p.w - 2 : xLine + 2;
        return { ...p, x: newX };
    }

    function movePieceAwayFromHorizontal(p: Piece, yLine: number): Piece {
        const center = p.y + p.h / 2;
        const moveUp = center > yLine;
        const newY = moveUp ? yLine - p.h - 2 : yLine + 2;
        return { ...p, y: newY };
    }

    function splitByVertical(p: Piece, xLine: number): Piece[] {
        // No intersection
        if (!(p.x < xLine && xLine < p.x + p.w)) return [p];

        const leftW = xLine - p.x;
        const rightW = p.x + p.w - xLine;

        if (leftW >= MIN_PART_SIZE && rightW >= MIN_PART_SIZE) {
            const left: Piece = {
                ...p,
                id: nextId.current++,
                x: p.x,
                w: leftW,
                radii: { tl: p.radii.tl, tr: false, br: false, bl: p.radii.bl },
            };
            const right: Piece = {
                ...p,
                id: nextId.current++,
                x: xLine,
                w: rightW,
                radii: { tl: false, tr: p.radii.tr, br: p.radii.br, bl: false },
            };
            return [left, right];
        }

        // Too small to split: move piece away to one side
        return [movePieceAwayFromVertical(p, xLine)];
    }

    function splitByHorizontal(p: Piece, yLine: number): Piece[] {
        // No intersection
        if (!(p.y < yLine && yLine < p.y + p.h)) return [p];

        const topH = yLine - p.y;
        const bottomH = p.y + p.h - yLine;

        if (topH >= MIN_PART_SIZE && bottomH >= MIN_PART_SIZE) {
            const top: Piece = {
                ...p,
                id: nextId.current++,
                y: p.y,
                h: topH,
                radii: { tl: p.radii.tl, tr: p.radii.tr, br: false, bl: false },
            };
            const bottom: Piece = {
                ...p,
                id: nextId.current++,
                y: yLine,
                h: bottomH,
                radii: { tl: false, tr: false, br: p.radii.br, bl: p.radii.bl },
            };
            return [top, bottom];
        }

        // Too small to split: move piece away
        return [movePieceAwayFromHorizontal(p, yLine)];
    }

    function handleSplitClick() {
        console.log('handle Split Click');

        if (!containerRef.current) return;
        if (suppressNextClick.current) {
            suppressNextClick.current = false;
            return;
        }

        const xLine = mouse.x;
        const yLine = mouse.y;

        // 1) Vertical split pass
        const afterVertical: Piece[] = [];
        for (const p of pieces) {
            afterVertical.push(...splitByVertical(p, xLine));
        }

        // 2) Horizontal split pass
        const afterHorizontal: Piece[] = [];
        for (const p of afterVertical) {
            afterHorizontal.push(...splitByHorizontal(p, yLine));
        }

        setPieces(afterHorizontal);
    }

    // Derived preview pill when drawing
    const preview = drawing.current.active ? { ...drawing.current } : null;

    return (
        <div className="app-root">
            <main
                className="board w-full"
                ref={containerRef}
                onMouseMove={onMouseMove}
                onMouseDown={onContainerMouseDown}
                onMouseUp={onContainerMouseUp}
                onClick={handleSplitClick}
            >
                {/* Crosshair lines */}
                <div
                    className="v-line"
                    style={{ left: `${mouse.x}px` }}
                    aria-hidden="true"
                />
                <div
                    className="h-line"
                    style={{ top: `${mouse.y}px` }}
                    aria-hidden="true"
                />

                {/* Pills / Pieces */}
                {pieces
                    .slice()
                    .sort((a, b) => a.z - b.z)
                    .map((p) => (
                        <div
                            key={p.id}
                            data-piece-id={p.id}
                            className="piece"
                            onMouseDown={(e) => onPieceMouseDown(e, p.id)}
                            style={{
                                left: p.x,
                                top: p.y,
                                width: p.w,
                                height: p.h,
                                background: p.color,
                                border: `${BORDER_PX}px solid ${p.borderColor}`,
                                zIndex: p.z,
                                ...borderRadiusStyle(p.radii),
                            }}
                            role="button"
                            aria-label="Pill part"
                        />
                    ))}

                {/* Drawing preview */}
                {preview && (
                    <div
                        className="preview"
                        style={{
                            left: preview.x,
                            top: preview.y,
                            width: preview.w,
                            height: preview.h,
                            borderRadius: `${PILL_RADIUS}px`,
                        }}
                    />
                )}
            </main>
        </div>
    );
}
