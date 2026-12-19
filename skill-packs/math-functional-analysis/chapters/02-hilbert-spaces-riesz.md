# 希尔伯特空间、投影与里斯表示

## 内积与最近点

内积对第一变量线性，共轭对称且正定，诱导范数 $\|x\|^2=\langle x,x\rangle$。在此范数下完备的空间称希尔伯特空间。对 $y\ne0$ 展开 $\|x-\langle x,y\rangle y/\|y\|^2\|^2\ge0$ 得柯西施瓦茨不等式。内积范数满足平行四边形恒等式
$$\|x+y\|^2+\|x-y\|^2=2\|x\|^2+2\|y\|^2.$$
反之此式保证范数来自内积。实情形用 $(\|x+y\|^2-\|x-y\|^2)/4$ 恢复内积，平行四边形恒等式先给出可加性，再由连续性得实齐次性。复情形记上述实内积为 $B$，则 $\langle x,y\rangle=B(x,y)+iB(x,iy)$。$\ell^1$ 中取前两个标准基，等式两边为 8 和 4。

设 $C$ 是希尔伯特空间中非空闭凸集，$d=\inf_{z\in C}\|x-z\|$。取极小化列 $z_n$，中点在 $C$ 中，故
$$\|z_n-z_m\|^2\le2\|x-z_n\|^2+2\|x-z_m\|^2-4d^2.$$
右端趋零，完备性与闭性给出最近点 $p$，同一估计也证唯一。沿 $p+t(z-p)$ 在 $t=0$ 取右导数得 $\operatorname{Re}\langle x-p,z-p\rangle\le0$，展开平方可证此条件也充分。若 $C=M$ 为闭子空间，取正负及复数倍方向得 $x-p\perp M$，于是 $H=M\oplus M^\perp$。

## 标准正交基与帕塞瓦尔等式

对标准正交族 $(e_j)$ 与有限指标集 $F$，投影 $P_Fx=\sum_{j\in F}\langle x,e_j\rangle e_j$ 满足
$$\|x-P_Fx\|^2=\|x\|^2-\sum_{j\in F}|\langle x,e_j\rangle|^2.$$
由此得贝塞尔不等式，每个 $x$ 至多有可数个非零系数。若有限线性组合稠密，则由最佳逼近性知残差趋零，得帕塞瓦尔等式 $\|x\|^2=\sum_j|\langle x,e_j\rangle|^2$。反之等式对所有向量成立就保证稠密。删去一基向量后，该向量对剩余各项的系数全为零，等式失效。

## 泛函表示与伴随

里斯表示定理称，每个连续线性泛函 $\ell$ 唯一写成 $\ell(x)=\langle x,y\rangle$ 且 $\|\ell\|=\|y\|$。非零时取单位向量 $u\perp\ker\ell$，则 $x-\ell(x)u/\ell(u)\in\ker\ell$。与 $u$ 取内积得 $\ell(x)=\ell(u)\langle x,u\rangle$，故 $y=\overline{\ell(u)}u$。唯一性用两代表元之差检验，范数由柯西施瓦茨不等式及沿 $y$ 的取值得到。

给定有界线性 $T:H\to K$，对 $x\mapsto\langle Tx,z\rangle$ 用表示定理得 $T^*z$，即 $\langle Tx,z\rangle=\langle x,T^*z\rangle$。由定义知 $T^*$ 线性，$\|T^*\|=\|T\|$，$\ker T^*=(\operatorname{im}T)^\perp$。例如 $\ell^2$ 上右移 $S$ 的伴随是左移，$S^*S=I$，而 $SS^*$ 把首坐标置零。
