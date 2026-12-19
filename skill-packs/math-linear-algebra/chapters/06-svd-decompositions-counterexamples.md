# 奇异值分解 SVD、伪逆与低秩近似

## 存在性与四个基本子空间

设 $A\in\mathbb F^{m\times n}$，$\mathbb F=\mathbb R$ 或 $\mathbb C$，秩为 $r$。$A^*A$ 自伴半正定且与 $A$ 同核。取其标准正交特征基 $v_i$，按特征值降序排列。对正特征值 $\sigma_i^2$ 令 $u_i=Av_i/\sigma_i$。由
$$u_i^*u_j=\frac{v_i^*A^*Av_j}{\sigma_i\sigma_j}=\delta_{ij}$$
可将 $u_1,\ldots,u_r$ 补成标准正交基。于是 $A=U\Sigma V^*$，其中 $U,V$ 分别为 $m,n$ 阶酉阵，$\Sigma$ 为 $m\times n$ 矩形对角阵。紧致形式为 $A=U_r\Sigma_rV_r^*=\sum_{i=1}^r\sigma_i u_iv_i^*$。

前 $r$ 个右、左奇异向量分别张成 $\operatorname{im}A^*,\operatorname{im}A$，余下的分别张成 $\ker A,\ker A^*$。零奇异值处不能用除法构造左向量。重复正奇异值对应的左右基可以同时作同一酉变换。

## 伪逆与病态性

令 $A^+=V_r\Sigma_r^{-1}U_r^*$，则 $AA^+=U_rU_r^*$，$A^+A=V_rV_r^*$，分别是到列空间与核的正交补的正交投影。全部最小二乘解为 $A^+b+z$，$z\in\ker A$。两项正交，所以唯一最小范数解是 $A^+b$。扰动沿 $u_i$ 的分量会放大 $1/\sigma_i$ 倍。满列秩时 $\kappa_2(A^*A)=(\sigma_1/\sigma_n)^2$，这解释了直接构造正规方程的精度损失。

## 截断误差与反例

$0\le k<r$ 时，取前 $k$ 项得 $A_k$。谱范数误差为 $\sigma_{k+1}$，Frobenius 范数误差平方为 $\sum_{i>k}\sigma_i^2$，两者都在秩不超过 $k$ 的逼近中最小。对任意此类 $B$，其核与前 $k+1$ 个右奇异向量所张成的空间有非零交。取交中单位向量 $x$，则 $\|(A-B)x\|=\|Ax\|\ge\sigma_{k+1}$。对平方和误差，令 $P$ 投影到 $\operatorname{im}B$，有 $\|A-B\|_F^2\ge\|(I-P)A\|_F^2$。被保留的能量 $\sum_i\sigma_i^2\|Pu_i\|^2$ 中权重至多为 1，总和至多为 $k$，故不超过前 $k$ 项能量。

矩阵 $\begin{pmatrix}0&3\\0&0\end{pmatrix}$ 的特征值全零，奇异值却为 3 和 0。只有对正规方阵，才可直接用酉对角化说明奇异值为特征值的模。单位阵的奇异值全部相同，任一秩一正交投影都给出最佳秩一逼近，最优解未必唯一。
