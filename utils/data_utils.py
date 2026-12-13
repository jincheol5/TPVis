import csv
import io
import pandas as pd
import numpy as np
from fastapi import UploadFile

class DataUtils:
    @staticmethod
    def validate_node_attr(
            node_attr:UploadFile,
            n_node:int
        )->bool:
        """
        node_attr file 검증

        검증 내용:
        - 첫 번째 행은 속성 이름 행으로, 속성 이름이 하나 이상 있어야 하고 각 이름은 빈 문자열이거나 공백만으로 이루어져 있으면 안 됩니다.
        - 두 번째 행은 자료형 행으로, string, integer, float 중 하나여야 합니다.
        - 세 번째 행부터는 실제 속성 값들입니다.
        - 각 데이터 행의 열 수가 속성 이름 개수와 같아야 합니다.
        - 데이터 행 개수가 노드 개수와 같아야 합니다.
        """
        allowed_types={"string","integer","float"}
        stream=io.TextIOWrapper(node_attr.file,encoding="utf-8-sig",newline="")
        try:
            rows=csv.reader(stream,strict=True)
            names=next(rows,[])
            if not names or any(not name.strip() for name in names):
                return False

            types=[item.strip() for item in next(rows,[])]
            if len(types)!=len(names) or not allowed_types.issuperset(types):
                return False

            count=0
            for count,row in enumerate(rows,1):
                if len(row)!=len(names):
                    return False
                for kind,value in zip(types,row):
                    if kind=="integer":
                        int(value)
                    elif kind=="float":
                        float(value)
            return count==n_node
        except (ValueError,csv.Error):
            return False
        finally:
            stream.detach()
            node_attr.file.seek(0)

    @staticmethod
    def preprocess_eventstream_df(eventstream_df:pd.DataFrame):
        """
        eventstream_df: [src,dst,t]
        - src
        - dst
        - t

        Return:
            eventstream_df
            node_map: 새 노드 ID로 인덱싱한 기존 노드 ID 리스트, 인덱스 0에는 0을 저장한다.
        """
        ### t 기준으로 오름차순 정렬
        eventstream_df=eventstream_df.sort_values(by="t",ascending=True,kind="stable")

        ### Remap node id to 1 ~ N
        used_nodes,inverse=np.unique(eventstream_df[["src","dst"]].to_numpy(),return_inverse=True)
        eventstream_df[["src","dst"]]=inverse.reshape(-1,2)+1
        node_map=[0,*used_nodes.tolist()]
        return eventstream_df,node_map

    @staticmethod
    def convert_node_attr_to_df(node_attr:UploadFile)->pd.DataFrame:
        stream=io.TextIOWrapper(node_attr.file,encoding="utf-8-sig",newline="")
        try:
            rows=csv.reader(stream,strict=True)
            names=next(rows)
            types=next(rows)
            dtype_map={"string":"string","integer":"int64","float":"float64"}
            df=pd.DataFrame(rows,columns=names)
            return df.astype({
                name:dtype_map[kind.strip()]
                for name,kind in zip(names,types)
            })
        finally:
            stream.detach()
            node_attr.file.seek(0)

    @staticmethod
    def convert_node_attr_df_to_dict_list(node_attr_df:pd.DataFrame,dataset_name:str)->list[dict]:
        node_attr_list=node_attr_df.to_dict(orient="records")
        for node_id,record in enumerate(node_attr_list,start=1):
            record.update(_id=f"{dataset_name}_{node_id}",dataset_name=dataset_name,node_id=node_id)
        return node_attr_list

    @staticmethod
    def convert_eventstream_df_to_dict_list(eventstream_df:pd.DataFrame,dataset_name:str)->list[dict]:
        ### 중복 event 제거
        eventstream_df=eventstream_df.drop_duplicates(subset=["src","dst","t"],keep="first")
        return [
            {
                "_id":f"{dataset_name}_{src}|{dst}|{t}",
                "dataset_name":dataset_name,
                "src":src,
                "dst":dst,
                "t":t
            }
            for src,dst,t in eventstream_df[["src","dst","t"]].itertuples(index=False,name=None)
        ]

    @staticmethod
    def convert_df_to_tuple_list(graph_df:pd.DataFrame)->list[tuple]:
        return list(graph_df.itertuples(index=False,name=None))
