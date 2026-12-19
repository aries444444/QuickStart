# 特征值、重数与对角化

## 判别链

令 $A\in\mathbb F^{n\times n}$，$n>0$。特征值 $\lambda$ 要求存在 **非零** $v$ 满足 $Av=\lambda v$，等价于 $p_A(\lambda)=0$，其中 $p_A(z)=\det(zI-A)$。特征空间 $E_\lambda=\ker(A-\lambda I)$ 包含零。相似变换 $S^{-1}AS$ 保持特征多项式，并把 $E_\lambda$ 映为 $S^{-1}E_\lambda$。

特征值的几何重数 $g_\lambda=\dim E_\lambda$ 不超过代数重数 $a_\lambda$。把特征空间的基扩为全空间的基，矩阵成为块上三角，左上块 $\lambda I_g$ 贡献因子 $(z-\lambda)^g$。不同特征值对应的特征空间之和为直和。对关系 $\sum_i v_i=0$ 施加 $\prod_{j\ne i}(A-\lambda_jI)$，仅剩 $v_i$ 乘非零常数。

因此下列条件等价。

1. 存在可逆 $P$ 使 $P^{-1}AP=D$ 为对角阵。
2. 存在特征向量基，即 $\sum_\lambda g_\lambda=n$。
3. $p_A$ 在指定域分裂，且每个 $g_\lambda=a_\lambda$。

由 $AP=PD$ 可见，$P$ 的列顺序必须与 $D$ 的对角元一致。$n$ 个互异根足够，单位阵说明并非必要。

## 最小多项式与投影

最小多项式 $m_A$ 是湮灭 $A$ 的最低次首一多项式。可对角化当且仅当 $m_A$ 分裂为互异一次因子。正向在对角基逐项验证。反向对各根构造
$$L_i(z)=\prod_{j\ne i}\frac{z-\lambda_j}{\lambda_i-\lambda_j}.$$
插值给出 $\sum_i L_i=1$，而 $(A-\lambda_iI)L_i(A)=0$，故任意 $v$ 分解为 $\sum_iL_i(A)v$。从而对多项式 $f$，有 $f(A)=\sum_i f(\lambda_i)L_i(A)$。

## 反例与快速核验

$J=\begin{pmatrix}2&1\\0&2\end{pmatrix}$ 有二重根 2，却只有一维特征空间。写 $J=2I+N$，$N^2=0\ne N$，则 $J^k=2^kI+k2^{k-1}N$，$k\ge1$。仅按对角元取幂会漏掉第二项。

旋转矩阵 $\begin{pmatrix}0&-1\\1&0\end{pmatrix}$ 在实域无特征值，在复域有互异根 $\pm i$。特征多项式分裂后，按代数重数计根，根之和为迹、积为行列式。这两项吻合仍不足以判定相似，比较 $J$ 与 $2I$ 即知。
