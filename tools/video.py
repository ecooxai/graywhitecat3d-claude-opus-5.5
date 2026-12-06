#!/usr/bin/env python3
"""Assemble the 60 s showcase videos.
Timeline: 10 s final work | 2 s first iteration | 13 s fast iterations | 5 s last iteration + text | 30 s final work.
Bottom bar (black): model name 40px white, elapsed minutes prominent to its right, agent tool + work hours smaller.
usage: python3 tools/video.py <W> <H> <clipDir> <out.mp4> <finalElapsedMin>
"""
import sys, os, glob, subprocess, datetime, tempfile, shutil

W, H, CLIP, OUT, FINAL_MIN = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3], sys.argv[4], int(sys.argv[5])
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BAR = 130
VH = H - BAR
FPS = 30
BOLD = '/usr/share/fonts/noto/NotoSans-Bold.ttf'
REG = '/usr/share/fonts/noto/NotoSans-Regular.ttf'
START = datetime.datetime(2026, 12, 6, 9, 22)
tmp = tempfile.mkdtemp(prefix='vid_')

iters = sorted(glob.glob(os.path.join(ROOT, 'agent/iterations/iter*.png')))
def elapsed(p):  # minutes since start, from the iteration log timestamp file (fallback: mtime)
    stamp = p.replace('.png', '.txt')
    if os.path.exists(stamp):
        return int(open(stamp).read().strip())
    t = datetime.datetime.fromtimestamp(os.path.getmtime(p))
    return max(0, int((t - START).total_seconds() // 60))

def esc(s):
    return s.replace('\\', '\\\\').replace(':', '\\:').replace("'", "’").replace('%', '\\%')

# compute name width approx for placement of the minutes label (Noto Sans Bold 40px ≈ 0.6em avg)
NAME_W = 318
def barf(minutes):
    nx = (W - (NAME_W + 30 + 150)) // 2
    return [f"pad={W}:{H}:0:0:black",
            f"drawtext=fontfile={BOLD}:text='Claude Opus 5.5':fontsize=40:fontcolor=white:x={nx}:y={VH}+20",
            f"drawtext=fontfile={BOLD}:text='{minutes} min':fontsize=40:fontcolor=0xFFC86B:x={nx + NAME_W + 30}:y={VH}+20",
            f"drawtext=fontfile={REG}:text='{esc('Claude Code  ·  work time 09:22 – 11:22 PST (2 h)')}':fontsize=22:fontcolor=0xA9B4BF:x=(w-text_w)/2:y={VH}+80"]

def overlay_text(txt, sub=None):
    f = [f"drawbox=x=0:y={VH//2-70}:w={W}:h={140 if sub else 100}:color=black@0.55:t=fill",
         f"drawtext=fontfile={BOLD}:text='{esc(txt)}':fontsize={56 if W > 1200 else 48}:fontcolor=white:x=(w-text_w)/2:y={VH//2-58}"]
    if sub:
        f.append(f"drawtext=fontfile={REG}:text='{esc(sub)}':fontsize=28:fontcolor=0xDDE6EE:x=(w-text_w)/2:y={VH//2+10}")
    return f

segs = []
def run(args):
    subprocess.run(['ffmpeg', '-y', '-loglevel', 'error'] + args, check=True)

def clip_seg(name, start, dur, minutes):
    out = os.path.join(tmp, name + '.mp4')
    vf = ','.join([f"scale={W}:{VH}"] + barf(minutes))
    run(['-framerate', str(FPS), '-start_number', str(start), '-i', os.path.join(CLIP, 'f%05d.jpg'), '-frames:v', str(dur * FPS),
         '-vf', vf, '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), out])
    segs.append(out)

def still_seg(name, img, dur, minutes, txt=None, sub=None, zoom=True):
    out = os.path.join(tmp, name + '.mp4')
    base = f"scale={W}:{VH}:force_original_aspect_ratio=decrease,pad={W}:{VH}:(ow-iw)/2:(oh-ih)/2:color=0x101418"
    vf = [base]
    if txt:
        vf += overlay_text(txt, sub)
    vf += barf(minutes)
    run(['-loop', '1', '-framerate', str(FPS), '-t', str(dur), '-i', img, '-vf', ','.join(vf),
         '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), out])
    segs.append(out)

# 1) 10 s final
clip_seg('a', 0, 10, FINAL_MIN)
# 2) 2 s first iteration
still_seg('b', iters[0], 2, elapsed(iters[0]), 'This is the first iteration', f'iteration 1  ·  {elapsed(iters[0])} min')
# 3) 13 s fast iterations (all but first and last)
mid = iters[1:-1]
per = 13.0 / max(1, len(mid))
acc = 0.0
for i, p in enumerate(mid):
    d = round(per * (i + 1), 3) - round(acc, 3)
    acc += d
    out = os.path.join(tmp, f'c{i:02d}.mp4')
    vf = [f"scale={W}:{VH}:force_original_aspect_ratio=decrease,pad={W}:{VH}:(ow-iw)/2:(oh-ih)/2:color=0x101418",
          f"drawtext=fontfile={BOLD}:text='iteration {i + 2}':fontsize=34:fontcolor=white:x=30:y=26"] + barf(elapsed(p))
    run(['-loop', '1', '-framerate', str(FPS), '-t', f'{d:.3f}', '-i', p, '-vf', ','.join(vf),
         '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', str(FPS), out])
    segs.append(out)
# 4) 5 s last iteration + text
still_seg('d', iters[-1], 5, elapsed(iters[-1]), f'Last iteration · #{len(iters)}', f'{len(iters)} iterations  ·  {elapsed(iters[-1])} min  ·  vision-only comparison')
# 5) 30 s final
clip_seg('e', 0, 30, FINAL_MIN)

lst = os.path.join(tmp, 'list.txt')
open(lst, 'w').write(''.join(f"file '{s}'\n" for s in segs))
run(['-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', OUT])
print(OUT, subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', OUT], capture_output=True, text=True).stdout.strip())
shutil.rmtree(tmp)
