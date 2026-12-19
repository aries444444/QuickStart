# 线性映射、秩与零度

## 核、像与商空间

对域 $\mathbb F$ 上线性映射 $T:V\to W$，$\ker T=T^{-1}(0)$，$\operatorname{im}T=T(V)$。给定一组基的像可唯一确定 $T$，因为必须按坐标线性延拓。任意生成组则有约束，其所有线性关系必须在像中成立。映射 $v+\ker T\mapsto Tv$ 良定义且为到像的同构，因为 $Tv=Tu$ 当且仅当 $v-u\in\ker T$。

**秩零度定理（rank-nullity）** 若 $V$ 有限维，则
$$\dim V=\dim\ker T+\dim\operatorname{im}T.$$
将核的基扩充为 $V$ 的基，新增向量的像张成像空间。若这些像有零组合，对应原向量的组合属于核，由扩充基无关知系数全零。

因此等维有限空间之间，单射、满射和可逆等价。去掉有限维条件，在多项式空间 $\mathbb R[x]$ 上，乘 $x$ 单射却漏掉常数 1，求导满射却消去所有常数。去掉等维条件，坐标嵌入 $\mathbb R^2\to\mathbb R^3$ 也给出反例。

## 方程组与消元

对 $A\in\mathbb F^{m\times n}$，$Ax=b$ 可解当且仅当 $b$ 属于列空间，等价于 $\operatorname{rank}[A\mid b]=\operatorname{rank}A=r$。有特解 $x_0$ 时通解为 $x_0+\ker A$，自由变量有 $n-r$ 个。$r=n$ 才有唯一解。若域有限且有 $q$ 个元素，共有 $q^{n-r}$ 个解。

行变换是左乘可逆矩阵，保留列之间的关系和零空间，可能改变列空间。化简矩阵的非零行给行空间的基，主元列的编号应回到原矩阵取列。例 $A=\begin{pmatrix}1&2&1\\2&4&2\end{pmatrix}$ 的列空间由 $(1,2)^T$ 张成。若 $b=(3,6)^T$，通解为 $(3-2s-t,s,t)^T$，若 $b=(3,5)^T$ 则无解。

## 复合的秩

设 $B:U\to V,A:V\to W$ 均线性且空间有限维。对 $A$ 限制在 $\operatorname{im}B$ 上应用秩零度定理得
$$r(AB)=r(B)-\dim(\ker A\cap\operatorname{im}B).$$
故 $r(A)+r(B)-\dim V\le r(AB)\le\min(r(A),r(B))$。取两个互补坐标轴上的投影，各有秩 1，复合却为零。矩阵乘法中不能随意消去非零因子。
