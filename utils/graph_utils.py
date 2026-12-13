import numpy as np
from typing import Any
from tqdm import tqdm


class GraphAlgorithm:
    @staticmethod
    def compute_foremost_path(
            eventstream:list[tuple],
            n_node:int
        )->np.ndarray:
        """
        Foremost Temporal Path.

        gamma_table: [N+1,N+1,4], 마지막 차원=(TR,p,hop,last_t)
        - TR: temporal reachability
        - p: predecessor node id
        - hop: 선택된 최초 도착 경로의 간선 수 (자기 자신은 0, 도달 불가는 INF)
        - last_t: last traversal time
        """
        INF=np.iinfo(np.int64).max # 정수 최대값

        ### Gamma Table
        gamma_table=np.zeros((n_node+1,n_node+1,4),dtype=np.int64)
        gamma_table[:,:,2:]=INF

        # Self Reachability
        idx=np.arange(1,n_node+1)
        gamma_table[idx,idx,0]=1
        gamma_table[idx,idx,1]=idx
        gamma_table[idx,idx,2:]=[0,-1]

        ### Compute Temporal Reachability
        for src,dst,t in eventstream:
            src_state=gamma_table[1:,src]
            dst_state=gamma_table[1:,dst]

            # 시간이 엄격히 증가하고 기존보다 일찍 도착하는 경로만 갱신
            update=(src_state[:,3]<t)&(t<dst_state[:,3])
            dst_state[update,0]=1
            dst_state[update,1]=src
            dst_state[update,2]=src_state[update,2]+1
            dst_state[update,3]=t
        return gamma_table

    @staticmethod
    def compute_shortest_path(
            eventstream:list[tuple],
            n_node:int
        )->np.ndarray:
        """
        Shortest Hop Temporal Path.

        < Gamma Table >
        gamma_table: [N+1,N+1,5], 마지막 차원=(TR,p,hop,first_t,last_t)
        p는 도착 노드 직전의 노드 ID이며, 자기 자신으로 가는 경로에서는
        자기 노드 ID, 도달할 수 없는 경우에는 0이다.

        < Backup State >
        동일 timestamp에서 노드의 경로 정보가 갱신되기 이전 상태를 백업하는 자료구조
        저장 규칙:
        - Timestamp가 변경되면 모든 백업을 삭제합니다.
        - 동일 timestamp에서는 각 Destination 노드의 상태를 최초 한 번만 백업합니다.

        backup_state:{
            "last_t": None,
            "prev_state": {}
        }
        last_t: 현재 처리 중인 이벤트의 timestamp
        previous: 현재 timestamp에서 갱신되기 이전의 노드별 경로 정보

        """
        INF=np.iinfo(np.int64).max

        ### Initialize Gamma Table
        gamma_table=np.zeros((n_node+1,n_node+1,5),dtype=np.int64)
        gamma_table[:,:,2:]=INF

        # Self Reachability
        idx=np.arange(1,n_node+1)
        gamma_table[idx,idx]=[1,0,0,-1,-1]
        gamma_table[idx,idx,1]=idx

        ### Initialize Path State
        backup_state={}
        backup_state.setdefault("last_t",None)
        backup_state.setdefault("prev_state",{})
        prev_state=backup_state["prev_state"]

        ### Compute Temporal Reachability
        for src,dst,t in eventstream:

            # Timestamp 변경 시 이전 상태 제거
            if backup_state["last_t"]!=t:
                prev_state.clear()
                backup_state["last_t"]=t

            # dst의 갱신 이전 상태 저장 
            if dst not in prev_state: # 동일 timestamp에서 같은 dst들이 등장하는 경우 최초의 갱신 상태만 유지
                prev_state[dst]=gamma_table[1:,dst].copy()

            # src와 dst의 경로 정보
            src_state=prev_state.get(src,gamma_table[1:,src])
            dst_state=gamma_table[1:,dst]

            # 유효한 경로 확인
            src_hop=src_state[:,2]
            valid=(src_state[:,0]==1)&((src_hop==0)|(src_state[:,4]<t))

            # 새로운 경로가 더 짧은 경우: src까지 도달한 기존 경로에 새로운 Edge를 하나 추가했을 때 dst까지의 기존 경로보다 짧은지를 확인
            # hop=INF일 때 덧셈으로 인한 오버플로우를 피한다.
            update=valid&(src_hop<dst_state[:,2]-1)

            # 경로 갱신
            dst_state[update,0]=1
            dst_state[update,1]=src
            dst_state[update,2]=src_hop[update]+1
            dst_state[update,3]=np.where(src_hop[update]==0,t,src_state[update,3])
            dst_state[update,4]=t
        return gamma_table

