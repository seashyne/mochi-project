use super::*;
use crate::world::World;

fn player() -> Player {
    let world = World::from_manifest(
        "Room".into(),
        r#"{"objects":[{"type":"block","scale":{"x":20,"y":1,"z":20}}]}"#,
    )
    .unwrap();
    Player::new(&world)
}

#[test]
fn join_snapshot_keeps_events_and_state_from_player_added() {
    let (commands, _outbound) = mpsc::sync_channel(4);
    let (inbound, incoming) = mpsc::sync_channel(8);
    let mut player = player();
    let mut room = Room {
        identity: None,
        status: Status::Connecting,
        shard: None,
        peers: BTreeMap::new(),
        messages: VecDeque::new(),
        states: BTreeMap::new(),
        events: Vec::new(),
        objects: Vec::new(),
        joining_events: Vec::new(),
        bodies: Default::default(),
        incoming,
        commands,
        movement: Default::default(),
        stop: Default::default(),
        last_sent: Instant::now(),
    };
    let send = |kind: &str, data: Value| {
        inbound
            .send(Incoming::Event(wire::Event {
                kind: kind.into(),
                sender_id: "server".into(),
                data,
            }))
            .unwrap();
    };
    send("state_replicate", json!({"key":"Team","value":2}));
    send(
        "script_rpc",
        json!({"targetPlayerId":"self","eventName":"Welcome","data":{"team":2}}),
    );
    send(
        "script_rpc",
        json!({"targetPlayerId":"other","eventName":"Private","data":{}}),
    );
    room.poll(&mut player, 0.016);
    assert!(room.events.is_empty());
    assert!(room.states.is_empty());

    send(
        "room_state",
        json!({"playerId":"self","states":{"Team":1,"Round":5}}),
    );
    room.poll(&mut player, 0.016);
    assert_eq!(room.states["Team"], 2);
    assert_eq!(room.states["Round"], 5);
    assert_eq!(room.events, vec![("Welcome".into(), json!({"team":2}))]);
    room.poll(&mut player, 0.016);
    assert!(room.events.is_empty());
}

#[test]
#[ignore = "connects two guests briefly to the public TONNAM game room"]
fn native_guests_see_each_other_in_published_room() {
    let game = std::env::var("TONNAM_ROOM_GAME").expect("published game id");
    let mut first = Room::connect(game.clone(), None, Context::default());
    let mut second = Room::connect(game, None, Context::default());
    let mut a = player();
    let mut b = player();
    let deadline = Instant::now() + Duration::from_secs(18);
    while Instant::now() < deadline {
        first.poll(&mut a, 0.016);
        second.poll(&mut b, 0.016);
        if first.status == Status::Offline || second.status == Status::Offline {
            panic!("Room connection unavailable");
        }
        if let (Some(first_id), Some(second_id)) = (&first.identity, &second.identity) {
            if first.peers.contains_key(second_id) && second.peers.contains_key(first_id) {
                let pos = second.peers[first_id].target + Vec3::X * 0.1;
                a.correct(pos);
                first.broadcast(&a);
                let move_deadline = Instant::now() + Duration::from_secs(3);
                while Instant::now() < move_deadline {
                    first.poll(&mut a, 0.016);
                    second.poll(&mut b, 0.016);
                    if second.peers[first.identity.as_ref().unwrap()]
                        .target
                        .distance(pos)
                        < 0.01
                    {
                        return;
                    }
                    first.broadcast(&a);
                    std::thread::sleep(Duration::from_millis(50));
                }
                panic!("The second guest did not receive the movement update");
            }
        }
        std::thread::sleep(Duration::from_millis(30));
    }
    panic!("Guest peers were not visible in the same room before the deadline");
}
