# 伊辛模型与连续相变

## 平均场与朗道自由能

取自旋 $s_i=\pm1$，铁磁耦合 $J>0$，外场能量参数为 $h$。每对近邻只计一次，
$$H=-J\sum_{\langle ij\rangle}s_is_j-h\sum_i s_i.$$
以平均磁化 $m=\langle s_i\rangle$ 代替每个近邻，配位数为 $z$ 时，自洽方程为 $m=\tanh[\beta(zJm+h)]$，其中 $\beta=1/(k_BT)$。零场下右端在原点的斜率超过 1 时出现非零解，故平均场预言 $k_BT_c=zJ$。

零场下翻转全部自旋不改变能量。令 $t=(T-T_c)/T_c$，朗道自由能密度在小 $m$ 附近展开为
$$f=f_0+\tfrac12 at m^2+\tfrac14 bm^4-hm,\qquad a,b>0.$$
令 $\partial_m f=0$ 得 $atm+bm^3=h$。零场下 $t>0$ 只有极小点 $m=0$，$t<0$ 时出现两个等深极小点 $m=\pm\sqrt{-at/b}$。由二阶导数可判定此时原点已是极大点。

## 一维链的精确解

零场周期链的转移矩阵把每条键的玻尔兹曼权重写成矩阵元。令 $K=\beta J$，则
$$M=\begin{pmatrix}e^K&e^{-K}\\e^{-K}&e^K\end{pmatrix},\qquad Z_N=\operatorname{Tr}M^N=(2\cosh K)^N+(2\sinh K)^N.$$
任意正温下最大本征值严格占优。热力学极限中每格自由能 $-k_BT\ln(2\cosh K)$ 光滑，关联函数 $\langle s_0s_r\rangle=(\tanh K)^r$ 随距离衰减，无自发磁化。平均场给一维链预言的 $2J/k_B$ 因而是虚假的临界温度。

## 二维方格与临界指数

零场、各向同性近邻方格的临界点满足 $\sinh(2J/k_BT_c)=1$。先取无限体积极限，再令 $h\to0^+$，得到
$$m_s=\begin{cases}\left[1-\sinh^{-4}(2K)\right]^{1/8},&T<T_c,\\0,&T\ge T_c.\end{cases}$$
有限系统若先令外场为零，正负磁化的构型成对等权，平均磁化为零。取极限的次序决定能否选出一个有序相。

临界点附近用 $m_s\sim(-t)^{\beta_m}$、磁化率 $\chi\sim|t|^{-\gamma}$ 和关联长度 $\xi\sim|t|^{-\nu}$ 定义临界指数。二维方格的 $\beta_m=1/8$、$\gamma=7/4$、$\nu=1$，平均场则给出 $\beta_m=1/2$。下标用来区别临界指数和逆温。

若奇异自由能满足标度形式 $f_s=|t|^{2-\alpha}\Phi_\pm(h/|t|^\Delta)$，对场求一阶和二阶导数，消去 $\Delta$ 得 $\alpha+2\beta_m+\gamma=2$。二维伊辛模型的热容呈对数发散，对应 $\alpha=0$。
