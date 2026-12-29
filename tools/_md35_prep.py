"""
35 蛋白丝带 · 分子动力学方向 —— 物理预计算
用法：python3 tools/_md35_prep.py
输入：projects/35-.../source/7ow6.pdb（RCSB 公开坐标）
输出：projects/35-.../assets/md/md-data.json

只取 pMHC：A = HLA-A*11:01 重链 · B = β2M · C = KRAS G12D 肽（TCR 的 D/E 链不要）。

物理三层（运行时在 JS 里叠加）：
  1. 整体翻滚 —— 旋转扩散（运行时做，这里不管）
  2. 集体模态 —— ANM 弹性网络：Cα 为节点、15 Å 内连弹簧，取最低 8 个非平凡模态；
     振幅按能量均分 <q_k²> = kT/λ_k → 振幅 ∝ 1/√λ_k，整体归一到 RMS 位移 ≈ 1 Å
  3. 局部热涨落 —— 每原子各向同性抖动，σ = sqrt(B / 8π²)（B 因子 = 8π²<u²>/3 的单轴形式）
"""
import json, math, os
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJ = os.path.join(ROOT, 'projects', '35-protein-hero-蛋白丝带')
SRC = os.path.join(PROJ, 'source', '7ow6.pdb')
OUT = os.path.join(PROJ, 'assets', 'md', 'md-data.json')

CHAINS = {'A': 0, 'B': 1, 'C': 2}
ONE = dict(ALA='A', ARG='R', ASN='N', ASP='D', CYS='C', GLN='Q', GLU='E', GLY='G', HIS='H', ILE='I',
           LEU='L', LYS='K', MET='M', PHE='F', PRO='P', SER='S', THR='T', TRP='W', TYR='Y', VAL='V')
# 残基理化类别：0 疏水 · 1 极性 · 2 正电 · 3 负电
CLS = {**{k: 0 for k in 'AVLIMFWPGC'}, **{k: 1 for k in 'STNQYH'}, 'K': 2, 'R': 2, 'D': 3, 'E': 3}

atoms, residues = [], []          # residues: (chain, resSeq, icode, resn)
resIndex = {}
for line in open(SRC):
    if not line.startswith('ATOM'):
        continue
    ch = line[21]
    if ch not in CHAINS:
        continue
    alt = line[16]
    if alt not in ' A':
        continue
    el = line[76:78].strip() or line[12:16].strip()[0]
    if el == 'H':
        continue
    key = (ch, int(line[22:26]), line[26])
    resn = line[17:20]
    if key not in resIndex:
        resIndex[key] = len(residues)
        residues.append((ch, key[1], key[2], resn))
    atoms.append(dict(
        x=float(line[30:38]), y=float(line[38:46]), z=float(line[46:54]),
        b=float(line[60:66]), el=el, name=line[12:16].strip(), r=resIndex[key], ch=CHAINS[ch]))

P = np.array([[a['x'], a['y'], a['z']] for a in atoms])
center = P.mean(0)
P -= center

# —— 主轴对齐：最长轴 → x，次长 → y（方便后面摆机位）
cov = np.cov(P.T)
w, V = np.linalg.eigh(cov)
V = V[:, ::-1]
if np.linalg.det(V) < 0:
    V[:, 2] *= -1
P = P @ V

# —— Cα 节点
ca_idx = [-1] * len(residues)
for i, a in enumerate(atoms):
    if a['name'] == 'CA':
        ca_idx[a['r']] = i
assert all(i >= 0 for i in ca_idx), 'missing CA'
C = P[ca_idx]
N = len(C)

# —— ANM Hessian
CUT, GAMMA = 15.0, 1.0
H = np.zeros((3 * N, 3 * N))
for i in range(N):
    d = C[i + 1:] - C[i]
    r2 = (d * d).sum(1)
    for jj in np.nonzero(r2 < CUT * CUT)[0]:
        j = i + 1 + jj
        sup = -GAMMA * np.outer(d[jj], d[jj]) / r2[jj]
        H[3*i:3*i+3, 3*j:3*j+3] = sup
        H[3*j:3*j+3, 3*i:3*i+3] = sup
        H[3*i:3*i+3, 3*i:3*i+3] -= sup
        H[3*j:3*j+3, 3*j:3*j+3] -= sup
lam, vec = np.linalg.eigh(H)
assert np.all(lam[:6] < 1e-6 * lam[6:].max() + 1e-6), lam[:8]
K = 8
lam_k = lam[6:6 + K]
modes = vec[:, 6:6 + K].T.reshape(K, N, 3)        # 每个模态单位范数

# 均分：振幅 ∝ 1/√λ；整体缩放让所有模态叠加的 RMS 位移 ≈ 1.0 Å
amp = 1 / np.sqrt(lam_k)
msd = sum((amp[k] ** 2) * (modes[k] ** 2).sum() for k in range(K)) / N / 2  # sin² 平均 1/2
amp *= 1.0 / math.sqrt(msd)

# 每个残基的 ANM 均方涨落（用于「活跃度」着色：理论 vs 实验 B 因子）
rmsf_anm = np.sqrt(sum((amp[k] ** 2) * (modes[k] ** 2).sum(1) for k in range(K)) / 2)
bres = np.zeros(N); cnt = np.zeros(N)
for a in atoms:
    bres[a['r']] += a['b']; cnt[a['r']] += 1
bres /= cnt
corr = np.corrcoef(rmsf_anm, bres)[0, 1]

# 每个模态的「主角」——位移最大的区段（调试用）
def top(k):
    m = np.linalg.norm(modes[k], axis=1)
    i = np.argsort(-m)[:6]
    return [f"{residues[j][0]}{residues[j][1]}" for j in i]

# 肽段中心（凹槽光源位置）
pep = np.array([P[i] for i, a in enumerate(atoms) if a['ch'] == 2])
pep_c = pep.mean(0)
# 凹槽开口方向：肽段中心相对 HLA α1/α2（重链 1–180）质心的方向
a12 = np.array([P[i] for i, a in enumerate(atoms) if a['ch'] == 0 and residues[a['r']][1] <= 180])
groove_dir = pep_c - a12.mean(0)
groove_dir /= np.linalg.norm(groove_dir)

out = dict(
    note='7OW6 chains A(HLA) B(B2M) C(peptide); coords in Å, PCA-aligned, heavy atoms only',
    nAtoms=len(atoms), nRes=N,
    atoms=dict(
        xyz=np.round(P, 2).ravel().tolist(),
        b=[round(a['b'], 1) for a in atoms],
        el=''.join(a['el'][0] for a in atoms),
        res=[a['r'] for a in atoms],
        ca=[1 if a['name'] == 'CA' else 0 for a in atoms],
        bb=[1 if a['name'] in ('N', 'CA', 'C', 'O') else 0 for a in atoms],
    ),
    residues=dict(
        chain=[CHAINS[r[0]] for r in residues],
        seq=[r[1] for r in residues],
        aa=''.join(ONE.get(r[3], 'X') for r in residues),
        cls=[CLS.get(ONE.get(r[3], 'X'), 1) for r in residues],
        bAvg=np.round(bres, 1).tolist(),
        rmsfAnm=np.round(rmsf_anm, 3).tolist(),
    ),
    modes=dict(
        lam=np.round(lam_k, 5).tolist(),
        amp=np.round(amp, 4).tolist(),
        vec=np.round(modes, 5).ravel().tolist(),
    ),
    pepCenter=np.round(pep_c, 2).tolist(),
    grooveDir=np.round(groove_dir, 4).tolist(),
    extent=np.round(np.abs(P).max(0), 1).tolist(),
    # 回到 PDB 原坐标：P_pdb = P @ pca.T + pdbCenter（hero 网格就在 PDB 坐标系里）
    pdbCenter=center.tolist(),
    pca=V.tolist(),
)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(out, open(OUT, 'w'), separators=(',', ':'))
print(f'atoms {len(atoms)} · residues {N} · extent ±{out["extent"]} Å')
print('λ', np.round(lam_k, 4).tolist())
print('amp (Å/unit)', np.round(amp, 2).tolist())
for k in range(4):
    print(f'mode {k}: top', top(k))
print(f'ANM RMSF vs 实验 B 因子 相关 r = {corr:.2f}')
print('pep center', out['pepCenter'], 'groove dir', out['grooveDir'])
print('B range', min(a['b'] for a in atoms), max(a['b'] for a in atoms))
print(f'→ {os.path.relpath(OUT, ROOT)}  {os.path.getsize(OUT)/1024:.0f} KB')
