"""Resample the CC0 MakeHuman adult reference as sections and a hand mesh.

Reads only data files from an uninstalled Anny 0.6.2 wheel. Run with
NumPy and SciPy. The app does not need Python packages or the archive to
draw these sections. No image, model inference or network access here.
"""

import base64
import collections
import gzip
import hashlib
import io
import json
from pathlib import Path
import sys
import zipfile

import numpy as np
from scipy.ndimage import gaussian_filter1d

sha = "bad70bdc2be0dfa9880d60129c3a1339678f08f493184f637dc2825c3e27b8d2"
wheel = Path(sys.argv[1])
if hashlib.sha256(wheel.read_bytes()).hexdigest() != sha:
    raise ValueError("Expected anny-0.6.2-py3-none-any.whl")
z = zipfile.ZipFile(wheel)
root = "anny/data/mpfb2/"
data = z.read(root + "3dobjs/base.obj").decode().splitlines()
v = np.array([[float(x) for x in l.split()[1:4]] for l in data if l.startswith("v ")])
for label in ("asian", "african", "caucasian"):
    m = np.loadtxt(
        io.BytesIO(
            gzip.decompress(
                z.read(
                    root + "targets/macrodetails/" + label + "-female-young.target.gz"
                )
            )
        )
    )
    v[m[:, 0].astype(int)] += m[:, 1:] / 3
g = ""
groups = collections.defaultdict(set)
faces = []
for l in data:
    if l.startswith("g "):
        g = l[2:].strip()
    if l.startswith("f "):
        groups[g].update(int(x.split("/")[0]) - 1 for x in l.split()[1:])
    if g == "body" and l.startswith("f "):
        faces.append([int(x.split("/")[0]) - 1 for x in l.split()[1:]])
F = np.array(faces)
body = np.unique(F)
v[:, 1] -= v[body, 1].min()
v *= 0.1
rig = json.loads(z.read(root + "rigs/standard/rig.game_engine.json"))
point = lambda k: v[list(groups[rig[k]["head"]["cube_name"]])].mean(0)


# Straighten the arm in a bone frame. The pose of the packaged mesh
# would otherwise shear the forearm sections on an axis-aligned slice.
def down(a, b):
    t = b - a
    n = t / np.linalg.norm(t)
    r = np.cross(n, [0.0, -1.0, 0.0])
    x, y, w = r
    K = np.array([[0, -w, y], [w, 0, -x], [-y, x, 0]])
    return (np.eye(3) + K + K @ K / (1 - n[1])).T


A, B, C = map(point, ["upperarm_l", "lowerarm_l", "hand_l"])
upper = (v - A) @ down(A, B)
lower = (v - B) @ down(B, C) - [0, np.linalg.norm(B - A), 0]
W = json.loads(z.read(root + "rigs/standard/weights.game_engine.json"))["weights"]
skin = np.zeros((len(v), 2))
for side, name in enumerate(["upperarm_l", "lowerarm_l"]):
    weights = np.asarray(W[name])
    skin[weights[:, 0].astype(int), side] = weights[:, 1]
arm = skin[:, 0, None] * upper + skin[:, 1, None] * lower
arm /= np.maximum(skin.sum(axis=1, keepdims=True), 1.0e-14)
arm[skin.sum(axis=1) < 0.00001] = np.where((v[:, 1] < B[1])[:, None], lower, upper)[
    skin.sum(axis=1) < 0.00001
]
arm[:, 1] = np.interp(
    arm[:, 1],
    [
        -0.66,
        -np.linalg.norm(C - B) - np.linalg.norm(B - A),
        -np.linalg.norm(B - A),
        0,
        0.1,
    ],
    [700, 904, 1107, 1339, 1439],
)
leg = 1000 * v.copy()
leg[:, 1] = np.interp(
    v[:, 1],
    [0, point("foot_l")[1], point("calf_l")[1], point("thigh_l")[1], v[body, 1].max()],
    [0, 86, 496, 862, 1720],
)
trunk = 1000 * v.copy()
trunk[:, 1] = np.interp(
    v[:, 1],
    [
        0,
        point("thigh_l")[1],
        point("upperarm_l")[1],
        point("neck_01")[1],
        v[body, 1].max(),
    ],
    [0, 862, 1339, 1421, 1720],
)
arm[:, [0, 2]] *= 1000
angles = np.arange(192) * (2 * np.pi / 192)
AUDIT = "--audit" in sys.argv


def capture(verts, mask, ys):
    faces = F[mask]
    edges = np.unique(
        np.sort(
            np.stack([faces, np.roll(faces, -1, axis=1)], axis=2).reshape(-1, 2), axis=1
        ),
        axis=0,
    )
    a, b = verts[edges].transpose(1, 0, 2)
    out = []
    for y in ys:
        ok = (a[:, 1] <= y) != (b[:, 1] <= y)
        p, q = a[ok], b[ok]
        points = (p + (q - p) * ((y - p[:, 1]) / (q[:, 1] - p[:, 1]))[:, None])[
            :, [0, 2]
        ]
        lo, hi = points.min(0), points.max(0)
        mid, radius = (hi + lo) * 0.5, (hi - lo) * 0.5
        normal = (points - mid) / radius
        theta = np.arctan2(normal[:, 0], normal[:, 1])
        r = np.interp(angles, theta, np.linalg.norm(normal, axis=1), period=2 * np.pi)
        gap = np.max(np.diff(np.sort(np.r_[theta, theta.min() + 2 * np.pi])))
        if gap > 1.0 or np.min(r) < 0.5 or np.max(r) > 1.35:
            raise ValueError(f"Unreliable section at {y}")
        if AUDIT:
            print(
                y,
                len(points),
                "/".join(map(str, np.rint(mid).astype(int))),
                "/".join(map(str, np.rint(radius).astype(int))),
                np.round([gap, r.min(), r.max()], 2),
            )
        out.append(r - 1)
    sample = gaussian_filter1d(out, 0.85, axis=0)
    sample = gaussian_filter1d(sample, 4.0, axis=1, mode="wrap")
    return sample


centroid = v[F].mean(1)
xf, yf, zf = centroid.T
armfaces = (xf > 0.137) & (xf > 0.253 - (yf - 1.09) * 0.92)
legfaces = (xf > 0) & (yf < 0.805)
trunkfaces = np.abs(xf) < 0.172 + np.maximum(0, 1.02 - yf) * 0.22
ranges = dict(
    arm=(arm, armfaces, 920, 1280),
    leg=(leg, legfaces, 120, 760),
    trunk=(trunk, trunkfaces, 820, 1200),
)

# Four fractional digits of the normalized radius at 48 directions.
# Omit the upper torso where the axillae break radial monotonicity.
lines = [
    "// Generated by tools/sections.py from CC0 MakeHuman data (Anny 0.6.2).",
    "// Radii relative to the bounding ellipse. See AVATAR-SOURCES.md.",
    "export const sections={",
]
for name, (V, mask, lo, hi) in ranges.items():
    seq = capture(V, mask, range(lo, hi + 1, 10))
    lines.append(f" {name}:{{lo:{lo},r:[")
    for row in np.rint(seq[:, ::4] * 1e4).astype(int):
        lines.append("  " + json.dumps(row.tolist(), separators=(",", ":")) + ",")
    lines.append(" ]},")
lines.append("};")
out = Path(__file__).resolve().parents[1] / "Companion-2.5" / "avatar" / "sections.js"
out.write_text("\n".join(lines) + "\n", encoding="utf8", newline="\n")
print(out, out.stat().st_size, "bytes")


def refine_quads(samples, faces):
    """One Catmull-Clark step on positions and skin weights together."""
    adjacent = [[] for _ in samples]
    neighbours = [set() for _ in samples]
    border = [[] for _ in samples]
    edges = collections.defaultdict(list)
    centres = samples[faces].mean(axis=1)
    for f, quad in enumerate(faces):
        for i, a in enumerate(quad):
            b = quad[(i + 1) % 4]
            adjacent[a].append(f)
            neighbours[a].add(b)
            neighbours[b].add(a)
            edges[min(a, b), max(a, b)].append(f)
    points = []
    indices = {}
    for (a, b), incident in edges.items():
        indices[a, b] = indices[b, a] = len(samples) + len(points)
        s = samples[a] + samples[b]
        if len(incident) == 2:
            points.append((s + centres[incident].sum(axis=0)) * 0.25)
        else:
            if len(incident) != 1:
                raise ValueError("Non-manifold reference hand")
            points.append(s * 0.5)
            border[a].append(b)
            border[b].append(a)
    first = len(samples) + len(points)
    fine = np.vstack([samples, points, centres])
    rim = []
    for a, ring in enumerate(neighbours):
        if border[a]:
            l, r = border[a]
            fine[a] = 0.75 * samples[a] + 0.125 * (samples[l] + samples[r])
            rim.append(a)
            rim.extend(indices[a, b] for b in (l, r) if a < b)
        else:
            n = len(ring)
            faces_avg = centres[adjacent[a]].mean(axis=0)
            near = samples[sorted(ring)].mean(axis=0)
            fine[a] = (faces_avg + near + (n - 2) * samples[a]) / n
    quads = [
        [a, indices[a, q[(i + 1) % 4]], first + j, indices[a, q[i - 1]]]
        for j, q in enumerate(faces)
        for i, a in enumerate(q)
    ]
    return fine, np.array(quads), rim


def reference_hand():
    # Local axes point toward the thumb, fingertips and back of the hand.
    down = point("middle_01_l") - C
    down /= np.linalg.norm(down)
    across = point("index_01_l") - point("pinky_01_l")
    across -= down * (down @ across)
    across /= np.linalg.norm(across)
    axes = np.array([across, down, np.cross(across, down)]).T
    q = (v - C) @ axes * 1000
    # This plane passes between two closed wrist loops on the pinned asset.
    mask = (np.linalg.norm(q, axis=1) < 206) & (q[:, 1] > -34)
    ids, faces = np.unique(F[mask[F].all(1)], return_inverse=True)
    faces = faces.reshape(-1, 4)
    if (len(ids), len(faces)) != (1669, 1658):
        raise ValueError("Unexpected wrist topology")
    names = [
        f"{digit}_0{k}_l"
        for digit in ["index", "middle", "ring", "pinky", "thumb"]
        for k in range(1, 4)
    ]
    skin = np.zeros((len(v), 17))
    for j, name in enumerate(["hand_l"] + names + ["lowerarm_l"]):
        w = np.asarray(W[name])
        skin[w[:, 0].astype(int), j] = w[:, 1]
    fine, quads, rim = refine_quads(np.column_stack([q[ids], skin[ids]]), faces)
    if len(rim) != 40:
        raise ValueError("Unexpected wrist loop")
    ends = [
        v[list(groups[rig[n]["tail"]["cube_name"]])].mean(axis=0)
        for n in names[2::3]
    ]
    joints = (np.array(list(map(point, names)) + ends) - C) @ axes * 1000

    def relaxed(local):
        # Narrow the open pose and let the thumb point down. A smooth
        # field keeps webbing and the full joint chain registered.
        x, y, z = local.T
        def step(x):
            u = np.clip(x, 0, 1)
            return u*u*(3-2*u)
        bend = step((x-28)/38)*step((-z-9)/31)*step((130-y)/38)
        spread = step((y-60)/93)
        wrist = np.minimum(y, 0)
        return np.column_stack([
            x*(1-.23*spread) + .028*y - 14*bend + .44*wrist,
            .954*y + 15*bend,
            .94*z + 9*bend + .13*wrist,
        ])

    wt = fine[:, 3:]
    # The app and the fitted cloth guide share a two-link skin contract.
    ids = np.argsort(-wt, axis=1, kind="stable")[:, :2]
    w = np.take_along_axis(wt, ids, axis=1)
    encoded = np.rint(w * 255 / w.sum(axis=1, keepdims=True)).astype(int)
    encoded[:, 0] += 255 - encoded.sum(axis=1)
    assert encoded.min() >= 0 and encoded.max() <= 255
    def pack(values, dtype):
        return base64.b64encode(values.astype(dtype).tobytes()).decode("ascii")
    payload = {
        "rim": list(map(int, rim)),
        "joints": np.round(relaxed(joints), 3).tolist(),
        "points": pack(np.rint(relaxed(fine[:, :3])*100), "<i2"),
        "faces": pack(quads, "<u2"),
        "weights": pack(np.column_stack([ids, encoded]), "u1"),
    }
    output = out.with_name("hand-data.js")
    output.write_text(
        "// MakeHuman CC0 via Anny 0.6.2. Generated by tools/sections.py.\n"
        + "export const hand=" + json.dumps(payload, separators=(",", ":")) + ";\n",
        encoding="utf8", newline="\n",
    )
    print(output, output.stat().st_size, "bytes")


reference_hand()
