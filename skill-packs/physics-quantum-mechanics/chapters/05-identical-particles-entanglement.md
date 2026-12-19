# 全同粒子、纠缠与密度矩阵

## 交换对称性与泡利原理

以 $x$ 表示位置和自旋的全部变量。交换两个全同粒子，玻色子的总波函数对称，费米子的总波函数反对称。取两个正交归一的单粒子态 $a,b$，
$$\Psi_\pm(x_1,x_2)=\frac{a(x_1)b(x_2)\pm b(x_1)a(x_2)}{\sqrt2}.$$
若令 $a=b$，反对称组合为零。这就是泡利不相容原理。对 $N$ 个正交归一的自旋轨道，归一化的费米子态可写成斯莱特行列式 $\Psi=(N!)^{-1/2}\det[\phi_i(x_j)]$，交换粒子就是交换两列。

三维空间中，自旋统计定理把整数自旋与玻色统计、半整数自旋与费米统计联系起来，其证明依赖相对论量子场论。两个电子可以占据同一空间轨道，此时空间部分对称，自旋部分必须取反对称单重态。

## 纯态、混合态与部分迹

以概率 $p_i$ 制备归一化态 $|\psi_i\rangle$，密度矩阵为 $\rho=\sum_i p_i|\psi_i\rangle\langle\psi_i|$。它半正定且迹为 1，$\langle A\rangle=\operatorname{Tr}(\rho A)$。纯态满足 $\operatorname{Tr}\rho^2=1$，混合态则小于 1。

双自旋单重态 $|\Psi^-\rangle=(|\uparrow\downarrow\rangle-|\downarrow\uparrow\rangle)/\sqrt2$ 不能写成两个单粒子态的直积。只测第一个自旋时，对第二个取部分迹，
$$\rho_1=\operatorname{Tr}_2|\Psi^-\rangle\langle\Psi^-|=\tfrac12 I,\qquad \operatorname{Tr}\rho_1^2=\tfrac12.$$
若改为等概率制备上述两个直积态，单看第一个自旋仍得 $I/2$。两边都沿 $x$ 测量时，单重态结果必相反，统计混合的结果却互不相关。

## 贝尔不等式与 CHSH 检验

两边各选两个测量方向，结果记为 $\pm1$。在测量选择与隐变量独立的局域隐变量模型中，可对每次赋值写出 $A(B+B')+A'(B-B')=\pm2$。取平均得 CHSH 不等式
$$|S|=|E(a,b)+E(a,b')+E(a',b)-E(a',b')|\le2.$$
单重态的相关函数为 $E(a,b)=-\hat{\mathbf a}\cdot\hat{\mathbf b}$。让 $a,a'$ 分别沿 $z,x$，$b,b'$ 分别沿 $(\hat{\mathbf z}\pm\hat{\mathbf x})/\sqrt2$，代入得 $|S|=2\sqrt2$。尽管联合统计违反该界限，任一端的边缘概率仍各为一半。

## 退相干

系统与环境耦合后，联合态可写成 $c_0|0\rangle|e_0\rangle+c_1|1\rangle|e_1\rangle$。略去环境，系统密度矩阵的非对角元变为 $\rho_{01}=c_0c_1^*\langle e_1|e_0\rangle$。环境态越容易区分，重叠越小，系统的干涉条纹越淡。即使联合态仍是纯态，子系统也可表现为混合态。
