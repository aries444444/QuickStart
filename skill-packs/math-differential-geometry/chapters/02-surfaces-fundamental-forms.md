# 曲面的两种基本形式

## 怎样量长度和面积

正则曲面在每点附近都有光滑参数化 $X:U\subset\mathbb R^2\to\mathbb R^3$，它把开集 $U$ 同胚地映到曲面的一块开邻域，且 $X_u\times X_v\ne0$。两偏导张成切平面。在这组基下，第一基本形式是空间内积在切平面上的限制。

$$
g=\begin{pmatrix}E&F\\F&G\end{pmatrix},
\qquad E=\langle X_u,X_u\rangle,\quad
F=\langle X_u,X_v\rangle,\quad G=\langle X_v,X_v\rangle.
$$

曲线 $X(u(t),v(t))$ 的速率平方为 $E\dot u^2+2F\dot u\dot v+G\dot v^2$。两坐标线正交等价于 $F=0$。由叉积的模得面积元 $dA=\sqrt{EG-F^2}\,du\,dv$。

## 法向的变化

局部选单位法向 $N$。因 $\langle N,N\rangle=1$，沿切向量 $w$ 的导数 $dN(w)$ 仍在切平面内。形算子 $S=-dN$ 定义第二基本形式 $\mathrm{II}(w,z)=\langle Sw,z\rangle$。对 $\langle N,X_u\rangle=0$ 求导可把法向的导数换成曲面的二阶导数，得到

$$
b=\begin{pmatrix}e&f\\f&g_2\end{pmatrix},
\qquad (e,f,g_2)=(\langle X_{uu},N\rangle,\langle X_{uv},N\rangle,\langle X_{vv},N\rangle).
$$

混合偏导相等，所以 $b$ 对称，$S$ 关于第一基本形式自伴，矩阵为 $g^{-1}b$。任一曲面上单位速曲线的法曲率为 $\langle\gamma'',N\rangle=\mathrm{II}(\gamma',\gamma')$，这可由 $\langle\gamma',N\rangle=0$ 求导看出。

## 主曲率、高斯曲率与平均曲率

解 $\det(b-kg)=0$ 得两个主曲率 $k_1,k_2$。沿正交单位主方向分解单位向量，若它与第一主方向夹角为 $\theta$，法曲率为 $k_1\cos^2\theta+k_2\sin^2\theta$，极值就是两个主曲率。

$$
K=\det S=\frac{eg_2-f^2}{EG-F^2},\qquad
H=\frac{\operatorname{tr}S}{2}
=\frac{Eg_2-2Ff+Ge}{2(EG-F^2)}.
$$

换法向会使两个主曲率与 $H$ 变号，$K$ 不变。半径为 $R$ 的球面取外法向 $N=X/R$，故 $S=-I/R$，$K=1/R^2$，$H=-1/R$。

## 圆柱展开与高斯绝妙定理

半径为 $R$ 的圆柱用周向弧长 $u$ 和高度 $v$ 参数化，取外法向。

$$
X(u,v)=(R\cos(u/R),R\sin(u/R),v),\qquad
g=I,\qquad b=\begin{pmatrix}-1/R&0\\0&0\end{pmatrix}.
$$

沿母线法向恒定，沿圆周每走一单位弧长法向转过 $1/R$ 弧度。因此 $K=0$，$H=-1/(2R)$。把圆柱沿母线剪开展平，第一基本形式保持不变，第二基本形式变为零。

高斯绝妙定理说，$K$ 完全由第一基本形式及其一、二阶导数决定，因此局部等距映射保持 $K$。圆柱与平面局部等距，球面上任何开片都无法等距展平。反过来，仅在一点算出相同的 $K$，还不足以断定两个邻域等距。
