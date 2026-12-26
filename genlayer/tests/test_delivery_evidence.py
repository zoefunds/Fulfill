import importlib.util
import json
import pathlib
import sys
import types
import unittest


class UserError(Exception):
    pass


class Return:
    def __init__(self, calldata):
        self.calldata = calldata


class Web:
    responses = {}
    calls = []

    @classmethod
    def get(cls, url):
        cls.calls.append(url)
        response = cls.responses[url]
        if isinstance(response, Exception):
            raise response
        return types.SimpleNamespace(status_code=200, body=response)


class VM:
    Return = Return
    UserError = UserError

    @staticmethod
    def run_nondet_unsafe(leader, validate):
        result = leader()
        if not validate(Return(result)):
            raise RuntimeError("Consensus rejected")
        return result


def identity(fn):
    return fn


gl = types.SimpleNamespace(
    Contract=object,
    vm=VM,
    public=types.SimpleNamespace(write=identity, view=identity),
    nondet=types.SimpleNamespace(web=Web, exec_prompt=lambda *args, **kwargs: {"verdict": "SUPPORTED"}),
)
module = types.ModuleType("genlayer")
module.gl = gl
module.u64 = int
sys.modules["genlayer"] = module
spec = importlib.util.spec_from_file_location("delivery_evidence", pathlib.Path(__file__).parents[1] / "delivery_evidence.py")
contract = importlib.util.module_from_spec(spec)
spec.loader.exec_module(contract)


class DeliveryEvidenceTests(unittest.TestCase):
    def setUp(self):
        Web.calls = []
        Web.responses = {"https://one.example": b"receipt one", "https://two.example": b"receipt two"}
        gl.nondet.exec_prompt = lambda *args, **kwargs: {"verdict": "SUPPORTED"}

    def create(self, links=None):
        return contract.DeliveryEvidence("order", "delivery", 2, json.dumps(links or list(Web.responses)))

    def test_each_link_is_fetched_independently_by_leader_and_validator(self):
        case = self.create()
        case.assess()
        self.assertEqual(Web.calls, list(Web.responses) * 2)
        self.assertEqual(json.loads(case.get_assessment()), {"verdict": "SUPPORTED", "sources": ["fetched", "fetched"]})
        with self.assertRaises(UserError):
            case.assess()

    def test_inaccessible_evidence_forces_indeterminate_but_all_links_are_attempted(self):
        Web.responses["https://one.example"] = RuntimeError("unreachable")
        case = self.create()
        case.assess()
        self.assertEqual(Web.calls, list(Web.responses) * 2)
        self.assertEqual(json.loads(case.get_assessment())["verdict"], "INDETERMINATE")

    def test_image_bytes_are_passed_to_each_vision_evaluator(self):
        png = b"\x89PNG\r\n\x1a\n" + b"sample-image"
        Web.responses["https://one.example"] = png
        seen = []
        def vision(*args, **kwargs):
            seen.append(kwargs.get("images"))
            return {"verdict": "SUPPORTED"}
        gl.nondet.exec_prompt = vision
        case = self.create()
        case.assess()
        self.assertEqual(seen, [[png], [png]])

    def test_prompt_contains_both_parties_and_all_evidence(self):
        prompts = []
        def assess(prompt, **kwargs):
            prompts.append(prompt)
            return {"verdict": "INDETERMINATE"}
        gl.nondet.exec_prompt = assess
        reference = json.dumps({"order": "test-order", "binding": "test-binding", "supplier": [0], "buyer": [1]})
        case = contract.DeliveryEvidence(reference, "delivery", 2, json.dumps(list(Web.responses)))
        case.assess()
        self.assertEqual(len(prompts), 2)
        for prompt in prompts:
            self.assertIn("receipt one", prompt)
            self.assertIn("receipt two", prompt)
            self.assertIn("counterevidence", prompt)
            self.assertIn("zero-based", prompt)

    def test_invalid_duplicate_and_excess_links_are_rejected(self):
        for links in (["http://example.com"], ["https://a", "https://a"], [f"https://{n}.example" for n in range(7)]):
            with self.subTest(links=links), self.assertRaises(UserError):
                self.create(links)

    def test_disagreement_does_not_store_a_verdict(self):
        results = iter([{"verdict": "SUPPORTED"}, {"verdict": "UNSUPPORTED"}])
        gl.nondet.exec_prompt = lambda *args, **kwargs: next(results)
        case = self.create()
        with self.assertRaises(RuntimeError):
            case.assess()
        self.assertEqual(case.get_assessment(), "")


if __name__ == "__main__":
    unittest.main()
