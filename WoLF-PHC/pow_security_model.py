# -*- coding: utf-8 -*-
import numpy as np
from mdptoolbox import mdp
from collections import namedtuple

# 定义状态结构
State = namedtuple('State', ['l_a', 'l_h', 'b_e', 'fork'])

class PoWSecurityModel:
    """
    基于马尔可夫决策过程（MDP）的PoW安全模型
    实现相对收益r_rel和最小双花价值v_d的计算
    """
    def __init__(self, alpha, r_s, k, gamma=0.99, chain_limit=30):
        """
        初始化PoW安全模型
        参数:
        - alpha: 攻击者算力占比
        - r_s: stale区块率
        - k: 确认区块数
        - gamma: 折现因子
        - chain_limit: 链长限制（用于控制状态空间大小）
        """
        # 模型参数
        self.alpha = alpha  # 攻击者算力占比
        self.r_s = r_s      # stale区块率
        self.k = k          # 确认区块数
        self.gamma = gamma  # 折现因子
        
        # 动作空间
        self.ACTIONS = {
            'ADOPT': 0,     # 放弃私有链
            'OVERRIDE': 1,  # 覆盖诚实链
            'MATCH': 2,     # 与诚实链等长
            'WAIT': 3,      # 继续挖私有链
            'EXIT': 4       # 完成双花攻击
        }
        
        self.num_actions = len(self.ACTIONS)
        
        # 分叉状态
        self.FORK_STATES = {
            'IRRELEVANT': 0,  # 分叉不相关
            'RELEVANT': 1,    # 分叉相关
            'STABLE': 2       # 分叉稳定
        }
        
        # 生成所有可能的状态
        self.states = self._generate_states()
        self.num_states = len(self.states)
        
        # 创建状态字典，用于快速查找状态索引
        self.state_dict = {state: idx for idx, state in enumerate(self.states)}
        
        # 计算终止状态索引
        max_chain_length = 10
        self.terminal_state = State(max_chain_length + 1, 0, 0, self.FORK_STATES['IRRELEVANT'])
        if self.terminal_state in self.states:
            self.terminal_state_idx = self.states.index(self.terminal_state)
        else:
            self.terminal_state_idx = None
    
    def _generate_states(self):
        """生成所有可能的状态"""
        states = []
        
        # 减少状态空间：只考虑实际可能的状态组合
        # 1. l_a和l_h的差值控制在[-3, 3]范围内，因为超过3个区块的差距攻击者通常会放弃
        # 2. 限制链长最大为10，因为实际场景中链长不会无限增长
        max_chain_length = 10
        max_diff = 3
        
        for l_a in range(max_chain_length + 1):
            for l_h in range(max_chain_length + 1):
                # 只考虑l_a和l_h差值在合理范围内的状态
                if abs(l_a - l_h) <= max_diff:
                    for b_e in range(min(l_a, max_chain_length) + 1):
                        for fork in self.FORK_STATES.values():
                            states.append(State(l_a, l_h, b_e, fork))
        
        # 添加终止状态（双花攻击成功）
        states.append(State(max_chain_length + 1, 0, 0, self.FORK_STATES['IRRELEVANT']))
        
        return states
    
    def _get_transition_probabilities(self, state, action):
        """
        计算状态转移概率
        
        参数:
        - state: 当前状态
        - action: 执行的动作
        
        返回:
        - transitions: 状态转移概率字典 {next_state: probability}
        """
        transitions = {}
        l_a, l_h, b_e, fork = state
        max_chain_length = 10
        
        # 首先检查是否为终止状态
        if l_a == max_chain_length + 1:
            # 终止状态是吸收状态
            transitions[state] = 1.0
            return transitions
        
        # 处理不同动作
        if action == self.ACTIONS['ADOPT']:
            # 放弃私有链，重置状态
            new_state = State(0, l_h, 0, self.FORK_STATES['IRRELEVANT'])
            transitions[new_state] = 1.0
        
        elif action == self.ACTIONS['OVERRIDE']:
            # 覆盖诚实链
            if l_a > l_h:
                new_state = State(0, l_a, 0, self.FORK_STATES['IRRELEVANT'])
                transitions[new_state] = 1.0
            else:
                # 无法覆盖时，状态不变
                transitions[state] = 1.0
        
        elif action == self.ACTIONS['MATCH']:
            # 与诚实链等长竞争
            if l_a == l_h and l_a > 0:
                # 攻击者链胜出概率（传播优势）
                gamma = 0.5
                # 攻击者链胜出
                new_state_win = State(0, l_a, 0, self.FORK_STATES['IRRELEVANT'])
                # 诚实链胜出
                new_state_lose = State(0, l_h, 0, self.FORK_STATES['IRRELEVANT'])
                transitions[new_state_win] = gamma
                transitions[new_state_lose] = 1 - gamma
            else:
                # 无法匹配时，状态不变
                transitions[state] = 1.0
        
        elif action == self.ACTIONS['WAIT']:
            # 继续挖私有链，不公开区块
            
            # 情况1: 攻击者挖出区块
            prob_attacker = self.alpha
            new_l_a = l_a + 1 if l_a < max_chain_length else l_a
            
            # 情况2: 诚实节点挖出有效区块
            prob_honest_valid = (1 - self.alpha) * (1 - self.r_s)
            new_l_h = l_h + 1 if l_h < max_chain_length else l_h
            
            # 情况3: 诚实节点挖出stale块
            prob_honest_stale = (1 - self.alpha) * self.r_s
            
            # 状态不变的情况：当链长已达最大值时，挖出的区块不会增加链长
            if new_l_a == l_a and new_l_h == l_h:
                # 所有挖出的区块都不会改变链长，所以状态保持不变
                transitions[state] = 1.0
            else:
                # 计算分叉状态变化
                new_fork = fork
                if fork == self.FORK_STATES['IRRELEVANT'] and new_l_h - new_l_a <= 1:
                    new_fork = self.FORK_STATES['RELEVANT']
                elif fork == self.FORK_STATES['RELEVANT'] and new_l_h - new_l_a > 2:
                    new_fork = self.FORK_STATES['IRRELEVANT']
                    
                # 处理攻击者挖出区块的情况
                if new_l_a > l_a:
                    state_attacker = State(new_l_a, l_h, b_e, fork)
                    transitions[state_attacker] = prob_attacker
                
                # 处理诚实节点挖出有效区块的情况
                if new_l_h > l_h:
                    state_honest_valid = State(l_a, new_l_h, b_e, new_fork)
                    transitions[state_honest_valid] = prob_honest_valid
                
                # 处理诚实节点挖出stale块的情况
                state_honest_stale = State(l_a, l_h, b_e, fork)
                transitions[state_honest_stale] = prob_honest_stale
        
        elif action == self.ACTIONS['EXIT']:
            # 完成双花攻击
            if l_a > l_h and l_a > self.k:
                # Exit是吸收状态
                exit_state = State(max_chain_length + 1, 0, 0, self.FORK_STATES['IRRELEVANT'])
                transitions[exit_state] = 1.0
            else:
                # 无法退出时，状态不变
                transitions[state] = 1.0
        
        # 确保概率和为1.0
        total_prob = sum(transitions.values())
        
        # 检查是否有状态未被正确添加
        if abs(total_prob - 1.0) > 1e-10:
            # 检查是否所有概率都应该归到当前状态（通常是因为动作无效）
            if total_prob == 0:
                transitions[state] = 1.0
            else:
                # 重新归一化概率
                for state_key in transitions:
                    transitions[state_key] /= total_prob
        
        return transitions
    
    def _get_reward(self, state, action, scenario='selfish_mining', **kwargs):
        """
        计算奖励
        
        参数:
        - state: 当前状态
        - action: 执行的动作
        - scenario: 场景类型 ('selfish_mining' 或 'double_spending')
        - kwargs: 额外参数
            - R: 区块奖励
            - C_m: 挖矿成本
            - v_tx: 交易价值
            - t: 攻击持续步数
        
        返回:
        - reward: 奖励值
        """
        l_a, l_h, b_e, fork = state
        R = kwargs.get('R', 5.0)
        C_m = kwargs.get('C_m', 1.0)
        v_tx = kwargs.get('v_tx', 10.0)
        t = kwargs.get('t', 1)
        
        if scenario == 'selfish_mining':
            # 自私挖矿场景
            if action == self.ACTIONS['ADOPT']:
                return 0.0
            elif action == self.ACTIONS['OVERRIDE']:
                if l_a > l_h:
                    return (l_a - b_e) * R
                return 0.0
            elif action == self.ACTIONS['MATCH']:
                if l_a == l_h:
                    # 攻击者链胜出概率（传播优势）
                    gamma = 0.5
                    return gamma * l_a * R
                return 0.0
            elif action == self.ACTIONS['WAIT']:
                # 等待时无直接奖励
                return 0.0
        
        elif scenario == 'double_spending':
            # 双花攻击场景
            if action == self.ACTIONS['EXIT']:
                if l_a > l_h and l_a > self.k:
                    return v_tx + (l_a - b_e) * R - C_m * t
                return 0.0
            elif action == self.ACTIONS['OVERRIDE']:
                if l_a > l_h:
                    return (l_a - b_e) * R - C_m
                return 0.0
            # 其他动作的挖矿成本
            return -C_m
        
        return 0.0
    
    def _build_transition_matrix(self):
        """
        构建状态转移概率矩阵
        
        返回:
        - T: 转移概率矩阵 [A x S x S]
        """
        num_actions = len(self.ACTIONS)
        num_states = len(self.states)
        T = np.zeros((num_actions, num_states, num_states))
        
        # 为每个状态和动作构建转移概率
        for s_idx, state in enumerate(self.states):
            for a_idx, (action_name, action) in enumerate(self.ACTIONS.items()):
                # 获取转移概率
                transitions = self._get_transition_probabilities(state, action)
                
                # 将转移概率映射到状态索引
                total_prob = 0.0
                for next_state, prob in transitions.items():
                    if next_state in self.states:
                        next_s_idx = self.states.index(next_state)
                        T[a_idx, s_idx, next_s_idx] = prob
                        total_prob += prob
                    else:
                        # 如果下一个状态不在状态列表中，打印警告
                        print(f"警告: 状态 {next_state} 不在状态列表中")
                
                # 确保每行概率和为1.0
                if abs(total_prob - 1.0) > 1e-10:
                    print(f"警告: 状态 {state}, 动作 {action_name} 的概率和为 {total_prob}")
                    # 重新归一化
                    if total_prob > 0:
                        for next_state, prob in transitions.items():
                            if next_state in self.states:
                                next_s_idx = self.states.index(next_state)
                                T[a_idx, s_idx, next_s_idx] = prob / total_prob
                    else:
                        # 如果没有有效转移，保持在当前状态
                        T[a_idx, s_idx, s_idx] = 1.0
        
        # 最后检查整个矩阵是否随机
        for a_idx in range(num_actions):
            for s_idx in range(num_states):
                row_sum = np.sum(T[a_idx, s_idx, :])
                if abs(row_sum - 1.0) > 1e-10:
                    # 如果行和不为1，将剩余概率分配到当前状态
                    T[a_idx, s_idx, s_idx] += (1.0 - row_sum)
                    
        return T
    
    def build_mdp(self, scenario='selfish_mining', **kwargs):
        """
        构建MDP模型
        
        参数:
        - scenario: 场景类型 ('selfish_mining' 或 'double_spending')
        - kwargs: 额外参数
            - R: 区块奖励
            - C_m: 挖矿成本
            - v_tx: 交易价值
            - t: 攻击持续步数
            - rho: 相对收益参数（仅自私挖矿场景）
        
        返回:
        - P: 转移概率矩阵 [A x S x S]
        - R: 奖励矩阵 [S x A]
        """
        # 初始化转移概率和奖励矩阵
        P = np.zeros((self.num_actions, self.num_states, self.num_states))
        R = np.zeros((self.num_states, self.num_actions))
        
        # 为每个状态和动作计算转移概率和奖励
        for state_idx, state in enumerate(self.states):
            for action_idx in range(self.num_actions):
                # 计算转移概率
                transitions = self._get_transition_probabilities(state, action_idx)
                
                # 将转移概率映射到状态索引并累加概率
                prob_sum = 0.0
                valid_transitions = []
                
                for next_state, prob in transitions.items():
                    if next_state in self.state_dict:
                        next_state_idx = self.state_dict[next_state]
                        valid_transitions.append((next_state_idx, prob))
                        prob_sum += prob
                
                # 确保概率和为1.0
                if prob_sum > 0:
                    # 归一化概率
                    for next_state_idx, prob in valid_transitions:
                        P[action_idx, state_idx, next_state_idx] = prob / prob_sum
                else:
                    # 如果没有有效转移，保持在当前状态
                    P[action_idx, state_idx, state_idx] = 1.0
                
                # 计算奖励
                reward = self._get_reward(state, action_idx, scenario, **kwargs)
                R[state_idx, action_idx] = reward
        
        # 最后检查并确保所有行的概率和为1.0
        for a_idx in range(self.num_actions):
            for s_idx in range(self.num_states):
                row_sum = np.sum(P[a_idx, s_idx, :])
                if abs(row_sum - 1.0) > 1e-10:
                    # 如果行和不为1，将剩余概率分配到当前状态
                    P[a_idx, s_idx, s_idx] += (1.0 - row_sum)
        
        # 处理自私挖矿场景的非线性目标线性化
        if scenario == 'selfish_mining':
            rho = kwargs.get('rho', 0.5)
            # 构造变换后的奖励
            for state_idx, state in enumerate(self.states):
                l_a, l_h, _, _ = state
                if l_a + l_h > 0:
                    # 诚实节点收益
                    r_h = l_h / (l_a + l_h)
                    # 攻击者收益
                    r_a = l_a / (l_a + l_h)
                    # 应用变换函数 w_ρ = (1-ρ)r_a - ρr_h
                    transform = (1 - rho) * r_a - rho * r_h
                    for action_idx in range(self.num_actions):
                        R[state_idx, action_idx] += transform
        
        return P, R
    
    def calculate_relative_revenue(self, alpha=0.3, R=5.0, epsilon=1e-6):
        """
        计算相对收益r_rel
        
        参数:
        - alpha: 攻击者算力占比
        - R: 区块奖励
        - epsilon: 收敛精度
        
        返回:
        - r_rel: 相对收益
        """
        self.alpha = alpha
        
        # 使用二分搜索寻找r_rel
        low = 0.0
        high = 1.0
        
        while high - low > epsilon:
            rho = (low + high) / 2
            
            # 构建MDP
            P, R_mdp = self.build_mdp('selfish_mining', R=R, rho=rho)
            
            # 求解MDP
            solver = mdp.PolicyIteration(P, R_mdp, self.gamma)
            solver.run()
            
            # 获取初始状态的最优值
            initial_state = State(0, 0, 0, self.FORK_STATES['IRRELEVANT'])
            initial_state_idx = self.state_dict[initial_state]
            v0 = solver.V[initial_state_idx]
            
            # 更新搜索区间
            if v0 > 0:
                low = rho
            else:
                high = rho
        
        return (low + high) / 2
    
    def calculate_double_spending_value(self, alpha=0.3, R=5.0, C_m=1.0, epsilon=1e-6):
        """
        计算最小双花价值v_d
        
        参数:
        - alpha: 攻击者算力占比
        - R: 区块奖励
        - C_m: 挖矿成本
        - epsilon: 收敛精度
        
        返回:
        - v_d: 最小双花价值
        """
        self.alpha = alpha
        
        # 使用二分搜索寻找v_d
        low = 0.0
        high = 100.0  # 初始上界
        
        # 扩展上界直到找到可行解
        while True:
            rho = high
            P, R_mdp = self.build_mdp('double_spending', R=R, C_m=C_m, v_tx=rho)
            solver = mdp.PolicyIteration(P, R_mdp, self.gamma)
            solver.run()
            
            initial_state = State(0, 0, 0, self.FORK_STATES['IRRELEVANT'])
            initial_state_idx = self.state_dict[initial_state]
            v0 = solver.V[initial_state_idx]
            
            if v0 > 0:
                break
            high *= 2
        
        # 二分搜索
        while high - low > epsilon:
            v_tx = (low + high) / 2
            
            # 构建MDP
            P, R_mdp = self.build_mdp('double_spending', R=R, C_m=C_m, v_tx=v_tx)
            
            # 求解MDP
            solver = mdp.PolicyIteration(P, R_mdp, self.gamma)
            solver.run()
            
            # 获取初始状态的最优值
            initial_state = State(0, 0, 0, self.FORK_STATES['IRRELEVANT'])
            initial_state_idx = self.state_dict[initial_state]
            v0 = solver.V[initial_state_idx]
            
            # 更新搜索区间
            if v0 > 0:
                high = v_tx
            else:
                low = v_tx
        
        return (low + high) / 2

# 测试代码
if __name__ == "__main__":
    # 初始化模型
    model = PoWSecurityModel(alpha=0.3, r_s=0.05, k=6)
    
    # 计算相对收益
    r_rel = model.calculate_relative_revenue(alpha=0.3, R=5.0)
    print(f"相对收益 r_rel: {r_rel:.6f}")
    
    # 计算最小双花价值
    v_d = model.calculate_double_spending_value(alpha=0.3, R=5.0, C_m=1.0)
    print(f"最小双花价值 v_d: {v_d:.6f}")