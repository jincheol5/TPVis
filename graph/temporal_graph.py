import pandas as pd

class TemporalGraph:
    """
    Temporal Graph
    - Directed
    - Homogeneous
    """
    def __init__(self):
        self.eventstream_df=None
        self.init_adj()

    def init_adj(self):
        # set/initialize incoming, outcoming adj for GNN
        self.in_adj=[[] for _ in range(self.n_node+1)]
        self.in_adj_t=[[] for _ in range(self.n_node+1)]

        self.out_adj=[[] for _ in range(self.n_node+1)]
        self.out_adj_t=[[] for _ in range(self.n_node+1)]

    def set_eventstream_df(self,eventstream_df:pd.DataFrame):
        self.eventstream_df=eventstream_df
        self.n_node=int(max(eventstream_df["src"].max(),eventstream_df["dst"].max()))
        self.n_event=len(eventstream_df)
        self.n_self_loop=(eventstream_df["src"]==eventstream_df["dst"]).sum()
        self.n_duplicate_event=eventstream_df.duplicated(subset=["src","dst","t"],keep="first").sum()

        # set adj
        for src,dst,t in eventstream_df.itertuples(index=False,name=None):
            # in_adj 
            self.in_adj[dst].append(src)
            self.in_adj_t[dst].append(t)

            # out_adj
            self.out_adj[src].append(dst)
            self.out_adj_t[src].append(t)