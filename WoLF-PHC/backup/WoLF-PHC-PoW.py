# -*- coding: utf-8 -*-
import torch
import numpy as np
import matplotlib.pyplot as plt
from collections import defaultdict
# 导入PoW安全模型
from pow_security_model import PoWSecurityModel


class WoLFPHCAgent:
    """
    WoLF-PHC智能体基类
    """
    def __init__(self, agent_id, state_dim, action_dim, learning_rate=0.1,
                 discount_factor=0.95, delta_win=0.01, delta_lose=0.04):
        # 智能体基本信息
        self.agent_id = agent_id
        self.state_dim = state_dim
        self.action_dim = action_dim
        self.learning_rate = learning_rate
        self.discount_factor = discount_factor
        self.delta_win = delta_win  # 赢时的学习率
        self.delta_lose = delta_lose  # 输时的学习率

        # Q表、策略和平均策略的初始化
        self.q_table = defaultdict(lambda: torch.zeros(action_dim))
        self.policy = defaultdict(lambda: torch.ones(action_dim) / action_dim)
        self.avg_policy = defaultdict(lambda: torch.ones(action_dim) / action_dim)
        self.state_count = defaultdict(int)

    def discretize_state(self, state):
        """将连续状态离散化为字符串键值"""
        if isinstance(state, (list, np.ndarray, torch.Tensor)):
            return str(tuple([round(float(x), 2) for x in state]))
        else:
            return str(state)

    def select_action(self, state, epsilon=0.1):
        """使用epsilon-greedy策略选择动作"""
        state_key = self.discretize_state(state)

        # 探索：以epsilon概率随机选择动作
        if np.random.random() < epsilon:
            return np.random.randint(self.action_dim)

        # 利用：根据当前策略选择动作
        probs = self.policy[state_key].numpy()
        return np.random.choice(self.action_dim, p=probs)

    def update(self, state, action, reward, next_state):
        """更新Q值、平均策略和当前策略"""
        state_key = self.discretize_state(state)
        next_state_key = self.discretize_state(next_state)

        # 更新状态访问计数
        self.state_count[state_key] += 1

        # Q-learning更新：Q(s,a) ← (1-α)Q(s,a) + α[r + γmaxQ(s',a')]
        old_q = self.q_table[state_key][action].item()
        max_next_q = torch.max(self.q_table[next_state_key]).item()
        new_q = old_q + self.learning_rate * (reward + self.discount_factor * max_next_q - old_q)
        self.q_table[state_key][action] = new_q

        # 更新平均策略：π̄(s,a) ← π̄(s,a) + [π(s,a) - π̄(s,a)] / N(s)
        learning_rate_avg = 1.0 / self.state_count[state_key]
        for a in range(self.action_dim):
            current_policy = self.policy[state_key][a].item()
            current_avg_policy = self.avg_policy[state_key][a].item()
            new_avg_policy = current_avg_policy + learning_rate_avg * (current_policy - current_avg_policy)
            self.avg_policy[state_key][a] = new_avg_policy

        # WoLF原理：根据当前表现调整学习率
        # 计算当前策略和平均策略的价值
        current_value = torch.sum(self.policy[state_key] * self.q_table[state_key]).item()
        avg_value = torch.sum(self.avg_policy[state_key] * self.q_table[state_key]).item()

        if current_value > avg_value:
            delta = self.delta_win  # 表现好时使用较小学习率
        else:
            delta = self.delta_lose  # 表现差时使用较大学习率

        # 更新策略：向最优动作方向调整
        best_action = torch.argmax(self.q_table[state_key]).item()

        for a in range(self.action_dim):
            if a == best_action:
                new_policy = self.policy[state_key][a].item() + delta
                self.policy[state_key][a] = new_policy
            else:
                new_policy = self.policy[state_key][a].item() - delta / (self.action_dim - 1)
                self.policy[state_key][a] = new_policy

        # 策略归一化
        policy_sum = torch.sum(self.policy[state_key]).item()
        for a in range(self.action_dim):
            normalized_policy = self.policy[state_key][a].item() / policy_sum
            self.policy[state_key][a] = normalized_policy

        # 确保策略为有效概率分布
        self.policy[state_key] = torch.clamp(self.policy[state_key], 1e-8, 1.0)
        self.policy[state_key] /= torch.sum(self.policy[state_key])


class PlatformAgent(WoLFPHCAgent):
    """平台智能体，负责调整区块奖励R"""

    def __init__(self, num_miners=3, alpha_p=0.1, gamma_p=0.95, theta_p_win=0.01, theta_p_lose=0.04,
                 initial_R=5.0, min_R=1.0, max_R=10.0, R_step=1.0):
        # 状态维度：R(1) + μ_vector(n) + v_d(1) + r_rel(1) = n + 3
        state_dim = 1 + num_miners + 1 + 1
        super().__init__("platform", state_dim=state_dim, action_dim=3,
                         learning_rate=alpha_p, discount_factor=gamma_p,
                         delta_win=theta_p_win, delta_lose=theta_p_lose)
        self.current_R = initial_R  # 当前区块奖励
        self.min_R = min_R  # 区块奖励下限
        self.max_R = max_R  # 区块奖励上限
        self.R_step = R_step  # 奖励调整步长

    def execute_action(self, action):
        """执行动作：调整区块奖励R"""
        if action == 0:  # 增加R
            self.current_R = min(self.max_R, self.current_R + self.R_step)
        elif action == 1:  # 保持R不变
            pass
        else:  # 减少R
            self.current_R = max(self.min_R, self.current_R - self.R_step)
        return self.current_R


class MinerAgent(WoLFPHCAgent):
    """矿工智能体，负责调整算力分配"""

    def __init__(self, miner_id, num_miners=3, lambda_i=0.3, alpha_i=0.1, gamma_i=0.95,
                 theta_i_win=0.01, theta_i_lose=0.04, initial_mu=5.0,
                 max_mu=40.0, mu_step=2.0):
        # 状态维度：μ_i(1) + μ_others(n-1) + R(1) + λ_i(1) = n + 2
        state_dim = 1 + (num_miners - 1) + 1 + 1
        super().__init__(f"miner_{miner_id}", state_dim=state_dim, action_dim=3,
                         learning_rate=alpha_i, discount_factor=gamma_i,
                         delta_win=theta_i_win, delta_lose=theta_i_lose)
        self.miner_id = miner_id
        self.lambda_i = lambda_i  # 成本系数
        self.current_mu = initial_mu  # 当前算力
        self.max_mu = max_mu  # 最大算力
        self.mu_step = mu_step  # 算力调整步长

    def execute_action(self, action):
        """执行动作：调整算力mu"""
        if action == 0:  # 增加算力
            self.current_mu = min(self.max_mu, self.current_mu + self.mu_step)
        elif action == 1:  # 保持算力不变
            pass
        else:  # 减少算力
            self.current_mu = max(0.1, self.current_mu - self.mu_step)  # 最小算力为0.1
        return self.current_mu


class BlockchainMARLEnvironment:
    """区块链多智能体强化学习环境"""

    def __init__(self, num_miners=3, N_blocks=144, max_total_hashrate=100):
        self.num_miners = num_miners
        self.N_blocks = N_blocks  # 每天出块数
        self.max_total_hashrate = max_total_hashrate  # 总算力上限

        # 初始化智能体
        self.platform = PlatformAgent(num_miners=num_miners)

        # 创建矿工，成本系数递增以体现差异性（测试用）
        self.miners = []
        for i in range(num_miners):
            lambda_i = 0.2 + 0.1 * i  # 成本系数从0.2到0.4递增
            miner = MinerAgent(i, num_miners=num_miners, lambda_i=lambda_i)
            self.miners.append(miner)

        # 计算初始总算力
        self.total_hashrate = sum(miner.current_mu for miner in self.miners)

        # 新效用函数参数
        self.alpha = 2.0  # 收益系数
        self.sigma = 1.0  # 收益调节参数
        self.beta = 0.5  # 算力权重
        self.tau = 1.0  # 安全指标影响系数
        self.alpha1 = 0.5  # 双花安全性权重

        # 安全相关参数
        self.attacker_ratio = 0.2  # 攻击者算力占比
        self.stale_rate = 0.05  # Stale块率
        self.confirmation_blocks = 6  # 确认区块数
        
        # 初始化PoW安全模型
        self.pow_security_model = PoWSecurityModel(
            alpha=self.attacker_ratio,  # 攻击者算力占比
            r_s=self.stale_rate,  # Stale块率
            k=self.confirmation_blocks  # 区块确认数
        )
        
        # 安全指标缓存
        self._security_metrics_cache = {}  # 缓存：{R: (v_d, r_rel)}

    def reset(self):
        """重置环境状态"""
        for miner in self.miners:
            miner.current_mu = 5.0  # 重置为初始算力
        self.platform.current_R = 5.0  # 重置为初始奖励
        self.total_hashrate = sum(miner.current_mu for miner in self.miners)

        return self.get_platform_state()

    def get_platform_state(self):
        """获取平台状态：R, μ_vector, v_d, r_rel"""
        miner_mus = [miner.current_mu for miner in self.miners]  # μ_vector

        # 计算安全指标（这里使用模拟值，实际应由外部算法提供）
        v_d, r_rel = self.calculate_security_metrics()

        # 平台状态：R + μ_vector + v_d + r_rel
        platform_state = [self.platform.current_R] + miner_mus + [v_d, r_rel]

        return platform_state

    def get_miner_state(self, miner_id):
        """获取矿工状态：μ_i, μ_others, R, λ_i"""
        miner = self.miners[miner_id]

        # 计算其他矿工算力向量 μ_others
        other_miners_mu = [m.current_mu for j, m in enumerate(self.miners) if j != miner_id]

        # 矿工状态：μ_i + μ_others + R + λ_i
        miner_state = [
            miner.current_mu,  # μ_i
            *other_miners_mu,  # μ_others (展开向量)
            self.platform.current_R,  # R
            miner.lambda_i  # λ_i
        ]

        return miner_state

    def calculate_relative_revenue(self):
        """
        计算相对收益 r_rel
        基于PoW安全模型的实现
        """
        # 使用PoW安全模型计算相对收益
        r_rel = self.pow_security_model.calculate_relative_revenue(
            alpha=self.attacker_ratio,  # 攻击者算力占比
            R=self.platform.current_R   # 区块奖励
        )

        return r_rel

    def calculate_security_metrics(self):
        """
        安全指标计算
        基于PoW安全模型的实现
        使用缓存优化，避免重复计算相同参数下的安全指标
        """
        current_R = self.platform.current_R
        
        # 检查缓存中是否已有当前R下的安全指标
        if current_R in self._security_metrics_cache:
            return self._security_metrics_cache[current_R]
        
        # 缓存中没有，需要重新计算
        # 使用PoW安全模型计算最小双花价值
        v_d = self.pow_security_model.calculate_double_spending_value(
            alpha=self.attacker_ratio,  # 攻击者算力占比
            R=current_R,  # 区块奖励
            C_m=0.1  # 挖矿成本（可根据实际情况调整）
        )

        # 计算相对收益 r_rel
        r_rel = self.calculate_relative_revenue()
        
        # 将结果存入缓存
        self._security_metrics_cache[current_R] = (v_d, r_rel)
        
        return v_d, r_rel

    def calculate_platform_reward(self):
        """
        计算平台奖励 - 使用新效用函数
        U' = α·[σ·(β·Σμ_i) - 1/2] - R + τ·[α₁·v_d + (1-α₁)·r_rel]
        """
        # 计算安全指标（使用缓存优化）
        v_d, r_rel = self.calculate_security_metrics()

        # 计算总算力
        total_mu = self.total_hashrate

        # 计算Sigmoid项: σ(β·Σμ_i)
        sigmoid_input = self.beta * total_mu
        sigmoid_term = 1 / (1 + np.exp(-sigmoid_input))

        # 计算效用项: α·[σ·(β·Σμ_i) - 1/2]
        utility_term = self.alpha * (sigmoid_term - 0.5)

        # 计算安全项: τ·[α₁·v_d + (1-α₁)·r_rel]
        security_term = self.tau * (self.alpha1 * v_d + (1 - self.alpha1) * r_rel)

        # 完整的新效用函数
        U_prime = utility_term - self.platform.current_R + security_term

        return U_prime

    def calculate_miner_reward(self, miner_id):
        """计算矿工奖励：收益 - 成本"""
        miner = self.miners[miner_id]

        # 计算挖矿概率
        if self.total_hashrate == 0:
            p_i = 1.0 / len(self.miners)  # 平均分配
        else:
            p_i = miner.current_mu / self.total_hashrate

        # 收益 = 挖矿概率 × 区块奖励 × 出块数
        revenue = p_i * self.platform.current_R * self.N_blocks

        # 成本 = 成本系数 × 算力
        cost = miner.lambda_i * miner.current_mu

        # 利润 = 收益 - 成本
        profit = revenue - cost

        return profit

    def step(self, platform_action, miner_actions):
        """环境步进：执行动作并返回奖励和新状态"""
        # 平台执行动作调整R
        new_R = self.platform.execute_action(platform_action)

        # 矿工执行动作调整算力
        new_total_hashrate = 0
        for i, (miner, action) in enumerate(zip(self.miners, miner_actions)):
            new_mu = miner.execute_action(action)
            new_total_hashrate += new_mu

        # 限制总算力不超过上限
        self.total_hashrate = min(new_total_hashrate, self.max_total_hashrate)

        # 计算平台奖励（使用新效用函数）
        platform_reward = self.calculate_platform_reward()

        # 计算矿工奖励
        miner_rewards = []
        for i, miner in enumerate(self.miners):
            miner_reward = self.calculate_miner_reward(i)
            miner_rewards.append(miner_reward)

        return platform_reward, miner_rewards, self.get_platform_state()


# 训练和分析函数保持不变
def train_mar_algorithm():
    """训练多智能体强化学习算法"""
    print("开始训练多智能体强化学习算法")

    # 初始化环境
    env = BlockchainMARLEnvironment(num_miners=3)

    # 训练参数
    num_episodes = 5000
    epsilon = 0.2  # 初始探索率

    # 记录训练指标
    metrics = {
        'platform_rewards': [],
        'total_hashrate': [],
        'current_R': [],
        'miner_profits': [],
        'security_metrics': [],  # 记录安全指标
        'miner_hashrates': [[] for _ in range(env.num_miners)]  # 各矿工算力
    }

    for episode in range(num_episodes):
        # 重置环境
        state = env.reset()

        # 平台选择动作
        platform_state = env.get_platform_state()
        platform_action = env.platform.select_action(platform_state, epsilon)

        # 各矿工选择动作
        miner_actions = []
        for i, miner in enumerate(env.miners):
            miner_state = env.get_miner_state(i)
            miner_action = miner.select_action(miner_state, epsilon)
            miner_actions.append(miner_action)

        # 执行动作，获取奖励和新状态
        platform_reward, miner_rewards, next_state = env.step(platform_action, miner_actions)

        # 更新平台智能体
        env.platform.update(platform_state, platform_action, platform_reward, next_state)

        # 更新各矿工智能体
        for i, miner in enumerate(env.miners):
            miner_state = env.get_miner_state(i)
            miner.update(miner_state, miner_actions[i], miner_rewards[i], next_state)

        # 记录指标
        metrics['platform_rewards'].append(platform_reward)
        metrics['total_hashrate'].append(env.total_hashrate)
        metrics['current_R'].append(env.platform.current_R)
        metrics['miner_profits'].append(np.mean(miner_rewards))

        # 记录各矿工算力
        for i, miner in enumerate(env.miners):
            metrics['miner_hashrates'][i].append(miner.current_mu)

        # 记录安全指标（每100轮记录一次）
        if episode % 100 == 0:
            v_d, r_rel = env.calculate_security_metrics()
            metrics['security_metrics'].append((v_d, r_rel, episode))

        # 衰减探索率
        epsilon = max(0.01, epsilon * 0.995)

        # 每100轮输出训练进度
        if episode % 100 == 0:
            avg_reward = np.mean(metrics['platform_rewards'][-100:]) if episode > 0 else platform_reward
            avg_hashrate = np.mean(metrics['total_hashrate'][-100:]) if episode > 0 else env.total_hashrate
            print(
                f"Episode {episode}: 平台奖励={avg_reward:.3f}, 总算力={avg_hashrate:.1f}, R={env.platform.current_R:.1f}")

    return env, metrics


def analyze_algorithm_performance(env, metrics):
    """分析算法性能并可视化结果"""
    print("\n=== 算法性能分析 ===")

    #这里是解决指标无法正常显示的问题
    plt.rcParams["font.family"] = ["SimHei", "WenQuanYi Micro Hei", "Heiti TC"]  # 优先用SimHei（Windows默认中文字体）
    plt.rcParams["axes.unicode_minus"] = False  # 解决负号显示问题

    print(f"最终平台奖励 R: {env.platform.current_R:.2f}")
    print(f"最终总算力: {env.total_hashrate:.2f}")

    # 计算最终安全指标
    v_d, r_rel = env.calculate_security_metrics()
    print(f"双花安全性指标(v_d): {v_d:.3f}")
    print(f"自私挖矿安全性指标(r_rel): {r_rel:.3f}")

    print("\n=== 矿工状态 ===")
    total_profit = 0
    for i, miner in enumerate(env.miners):
        profit = env.calculate_miner_reward(i)
        total_profit += profit
        print(f"矿工 {i}: 算力={miner.current_mu:.2f}, 成本系数={miner.lambda_i:.2f}, 利润={profit:.2f}")

    print(f"\n矿工总利润: {total_profit:.2f}")

    # 绘制性能图表
    plt.figure(figsize=(15, 12))

    # 平台奖励
    plt.subplot(3, 2, 1)
    plt.plot(metrics['platform_rewards'])
    plt.title('平台奖励 (新效用函数)')
    plt.xlabel('训练轮次')
    plt.ylabel('奖励值')
    plt.grid(True)

    # 总算力
    plt.subplot(3, 2, 2)
    plt.plot(metrics['total_hashrate'])
    plt.title('总算力变化')
    plt.xlabel('训练轮次')
    plt.ylabel('算力值')
    plt.grid(True)

    # 区块奖励 R
    plt.subplot(3, 2, 3)
    plt.plot(metrics['current_R'])
    plt.title('区块奖励 R')
    plt.xlabel('训练轮次')
    plt.ylabel('R值')
    plt.grid(True)

    # 矿工平均利润
    plt.subplot(3, 2, 4)
    plt.plot(metrics['miner_profits'])
    plt.title('矿工平均利润')
    plt.xlabel('训练轮次')
    plt.ylabel('利润值')
    plt.grid(True)

    # 各矿工算力变化
    plt.subplot(3, 2, 5)
    for i in range(env.num_miners):
        plt.plot(metrics['miner_hashrates'][i], label=f'矿工{i}')
    plt.title('各矿工算力变化')
    plt.xlabel('训练轮次')
    plt.ylabel('算力值')
    plt.legend()
    plt.grid(True)

    # 安全指标趋势
    plt.subplot(3, 2, 6)
    if metrics['security_metrics']:
        episodes = [m[2] for m in metrics['security_metrics']]
        v_d_values = [m[0] for m in metrics['security_metrics']]
        r_rel_values = [m[1] for m in metrics['security_metrics']]
        plt.plot(episodes, v_d_values, 'o-', label='双花安全性(v_d)')
        plt.plot(episodes, r_rel_values, 's-', label='自私挖矿安全性(r_rel)')
        plt.title('安全指标趋势')
        plt.xlabel('训练轮次')
        plt.ylabel('安全指标值')
        plt.legend()
        plt.grid(True)

    plt.tight_layout()
    plt.show()

    # 收敛性统计分析
    last_100_rewards = metrics['platform_rewards'][-100:] if len(metrics['platform_rewards']) >= 100 else metrics[
        'platform_rewards']
    reward_std = np.std(last_100_rewards) if len(last_100_rewards) > 0 else 0

    print(f"\n=== 收敛性分析 ===")
    print(f"最后{len(last_100_rewards)}轮奖励标准差: {reward_std:.4f}")

    if len(last_100_rewards) >= 50 and reward_std < 0.5:
        print(" 算法已收敛")
    elif len(last_100_rewards) >= 50:
        print(" 算法仍在学习")
    else:
        print(" 数据不足进行收敛性判断")


def run_simulation():
    """运行完整的仿真实验"""
    print("=" * 60)
    print("区块链多智能体强化学习仿真实验")
    print("=" * 60)

    # 显示参数设置
    print("\n参数设置:")
    print(f"- 矿工数量: 3")
    print(f"- 每日出块数: 144")
    print(f"- 平台学习率: {0.1}")
    print(f"- 矿工学习率: {0.1}")
    print(f"- 训练轮次: 1000")
    print(f"- 安全指标权重: 双花{0.5}, 自私挖矿{0.5}")

    # 运行训练
    env, metrics = train_mar_algorithm()

    # 分析性能
    analyze_algorithm_performance(env, metrics)

    return env, metrics


if __name__ == "__main__":
    # 运行完整的仿真实验
    env, metrics = run_simulation()