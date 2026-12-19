# 拓扑空间、积空间与商空间

## 开集与邻域

集合 $X$ 上的拓扑 $\mathcal T$ 包含 $\varnothing,X$，对任意并和有限交封闭。属于 $\mathcal T$ 的集合称为开集，补集为开集的集合称为闭集。闭集对任意交和有限并封闭。实线上 $\bigcap_{n\ge1}(-1/n,1/n)=\{0\}$，说明开集不能任取无限交。

一族集合 $\mathcal B$ 能作拓扑的基，当且仅当它覆盖 $X$，且每个 $x\in B_1\cap B_2$ 都落在某个 $B_3\subseteq B_1\cap B_2$ 中，其中 $B_i\in\mathcal B$。于是基元素的任意并对有限交封闭。子基只须先取有限交得到基，空交约定为 $X$。实线的两类开射线构成子基，交出开区间。

$A^\circ$ 是包含于 $A$ 的最大开集，$\overline A$ 是包含 $A$ 的最小闭集。$x\in\overline A$ 当且仅当每个含 $x$ 的开集都交 $A$，否则取该开集的补集即可排除 $x$。因此
$$\overline A=X\setminus(X\setminus A)^\circ,\qquad \partial A=\overline A\cap\overline{X\setminus A}=\overline A\setminus A^\circ.$$
在实线中 $\mathbb Q$ 和它的补集都稠密，故 $\partial\mathbb Q=\mathbb R$。子空间 $Y\subseteq X$ 的开集为 $Y\cap U$，$U$ 在 $X$ 中开，故 $A\subseteq Y$ 时 $\overline A^{\,Y}=Y\cap\overline A^{\,X}$。例如 $[0,1)$ 在 $[0,2]$ 中开，边界只有 1，在 $\mathbb R$ 中却还有边界点 0。

## 积拓扑与箱拓扑

积拓扑以各投影的开集原像为子基。基本开集 $\prod_i U_i$ 只有有限个坐标允许 $U_i\ne X_i$，故 $f:Y\to\prod_i X_i$ 连续当且仅当每个 $\pi_i f$ 连续。箱拓扑直接以任意开集的笛卡尔积为基，有限个因子时两者相同。

在 $\mathbb R^{\mathbb N}$ 中，$B=\prod_{n\ge1}(-1/n,1/n)$ 是箱开集。原点的每个积基本邻域总有未受限制的坐标，把该坐标改为 2 即离开 $B$。对角映射 $t\mapsto(t,t,\ldots)$ 的每个分量都连续，但 $B$ 的原像是 $\{0\}$，故对箱拓扑不连续。

## 商拓扑与映射的分解

给定满射 $q:X\to Y$，规定 $V$ 在 $Y$ 中开当且仅当 $q^{-1}(V)$ 在 $X$ 中开。这是使 $q$ 连续的最细拓扑。由 $(gq)^{-1}(U)=q^{-1}(g^{-1}(U))$，$g:Y\to Z$ 连续当且仅当 $gq$ 连续。因而连续映射 $f:X\to Z$ 若在每条纤维上常值，就唯一分解成 $f=gq$，且 $g$ 连续。

把 $[0,1]$ 的两端认作一点。$t\mapsto e^{2\pi it}$ 恰好识别这两个端点，诱导商空间到圆周的连续双射。商空间紧致，圆周豪斯多夫，故为同胚。若把区间改为 $[0,1)$ 而不作识别，仍有连续双射，但 $1-1/n$ 的像趋于 1，原序列却不趋于 0。
