from typing import Optional

class TemporalGraph:
    """
    Temporal Graph
    - Directed
    - Homogeneous
    """
    def __init__(self):
        self.dataset_name=None
        self.graph_info=None
        self.event_list=None
        self.node_attr_list=None

    def set_dataset(self,
            dataset_name:str,
            graph_info:dict,
            event_list:list[tuple],
            node_attr_list:Optional[list[dict]]
        ):
        self.dataset_name=dataset_name
        self.graph_info=graph_info
        self.event_list=event_list
        self.node_attr_list=node_attr_list

    def get_event_arr_list(self):
        """
        timestamp 기준으로 오름차순 정렬된 2차원 배열 형태로 반환
        """
        # DB에서 이미 timestamp 순으로 조회한 이벤트를 사용한다.
        return [list(event) for event in self.event_list]
