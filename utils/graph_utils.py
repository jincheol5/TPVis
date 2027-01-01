from math import ceil,nextafter
import numpy as np
from itertools import groupby,pairwise
from operator import itemgetter

PathHistory=dict[tuple[int,int],tuple[int,int]]
class GraphAlgorithm:
    @staticmethod
    def compute_foremost_path(
            eventstream:list[tuple],
            n_node:int,
            source_id:int
        )->np.ndarray:
        """
        Foremost Temporal Path.

        시간순 이벤트에서 source_id로부터 각 목적지까지 최초 도착 경로를 계산한다.
        gamma_table: [N+1,4], 마지막 차원=(TR,p,hop,last_t)
        - TR: temporal reachability
        - p: predecessor node id
        - hop: 선택된 최초 도착 경로의 간선 수 (자기 자신은 0, 도달 불가는 INF)
        - last_t: last traversal time
        """
        INF=np.iinfo(np.int64).max
        gamma_table=np.zeros((n_node+1,4),dtype=np.int64)
        gamma_table[:,2:]=INF
        gamma_table[source_id]=[1,source_id,0,-1]

        for src,dst,t in eventstream:
            # 시간순이므로 최초 도착한 목적지는 다시 갱신하지 않는다.
            if gamma_table[dst,0] or not gamma_table[src,0]:
                continue
            if src!=source_id and gamma_table[src,3]>=t:
                continue
            gamma_table[dst]=[1,src,gamma_table[src,2]+1,t]
        return gamma_table

    @staticmethod
    def compute_shortest_path(
            eventstream:list[tuple],
            n_node:int,
            source_id:int
        )->tuple[np.ndarray,PathHistory]:
        """
        Shortest Hop Temporal Path.

        시간순 이벤트에서 source_id로부터 각 목적지까지 최소 홉 경로를 계산한다.
        gamma_table: [N+1,5], 마지막 차원=(TR,p,hop,first_t,last_t)
        p는 도착 노드 직전의 노드 ID이며, 자기 자신으로 가는 경로에서는
        자기 노드 ID, 도달할 수 없는 경우에는 0이다.

        history[(도착 노드, 도착 시각)] = (직전 노드, 직전 노드 도착 시각)
        """
        INF=np.iinfo(np.int64).max
        gamma_table=np.zeros((n_node+1,5),dtype=np.int64)
        gamma_table[:,2:]=INF
        gamma_table[source_id]=[1,source_id,0,-1,-1]
        history:PathHistory={}

        # 같은 시각의 이벤트를 연속해서 사용하지 않도록 시각별로 일괄 갱신한다.
        for t,events in groupby(eventstream,key=itemgetter(2)):
            pending={}
            for src,dst,_ in events:
                if not gamma_table[src,0]:
                    continue
                hop=gamma_table[src,2]+1
                if hop>=gamma_table[dst,2] or (dst in pending and hop>=pending[dst][2]):
                    continue
                first_t=t if src==source_id else gamma_table[src,3]
                pending[dst]=(1,src,hop,first_t,t)
                history[dst,t]=(src,int(gamma_table[src,4]))

            for dst,state in pending.items():
                gamma_table[dst]=state
        return gamma_table,history

    @staticmethod
    def compute_aggregated_path(
            path_result:list[list[list[int]]],
            start_time:int,
            end_time:int,
            time_interval:int|float
        )->list[list[list[int|float]]]:
        """
        Aggregate → Maximal
        get_temporal_path_list의 결과를 목적지별로 집계한다.
        첫 구간은 시작 시각도 포함하며 각 구간은 오른쪽 경계를 포함한다.
        같은 구간의 이동은 [구간 시작 노드,마지막 도착 노드,구간 종료 시각]으로
        합치고, 이동 전 빈 구간은 [node,node,구간 종료 시각]으로 표시한다.
        마지막 구간의 종료 시각은 end_time이다.
        집계 후 다른 경로의 접두 경로인 경우 해당 목적지의 목록을 비운다.
        """
        if time_interval<=0 or end_time<start_time:
            raise ValueError("Invalid aggregation interval")

        def boundary(i):
            return start_time+i*time_interval

        aggregated=[[] for _ in path_result]
        for dst,path in enumerate(path_result):
            if not path:
                continue
            steps=aggregated[dst]
            for src,node,t in path:
                if not start_time<=t<=end_time:
                    raise ValueError("Path arrival is outside the aggregation range")
                # 균등 분할의 부동소수점 오차로 경계 이벤트가 다음 구간에 들어가지 않도록 한다.
                index=max(1,ceil(nextafter((t-start_time)/time_interval,0)))
                if index==len(steps):
                    # 같은 구간의 시작 노드는 유지하고 도착 노드만 갱신한다.
                    steps[-1][1]=node
                    continue
                for i in range(len(steps)+1,index):
                    steps.append([src,src,boundary(i)])
                steps.append([src,node,min(boundary(index),end_time)])

        # 사전순으로 정렬하면 접두 경로 바로 뒤에 이를 연장한 경로가 온다.
        ordered=sorted((dst for dst,path in enumerate(aggregated) if path),key=aggregated.__getitem__)
        for dst,next_dst in pairwise(ordered):
            path,following=aggregated[dst],aggregated[next_dst]
            if len(path)<len(following) and path==following[:len(path)]:
                aggregated[dst]=[]
        return aggregated
